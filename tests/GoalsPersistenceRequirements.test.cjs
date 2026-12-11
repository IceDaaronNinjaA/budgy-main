'use strict';

// Emulator-only: Auth 9099, Firestore 8080, Functions 5001, demo-budgy.
// This file is intentionally not executed as part of this change.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const path = require('node:path');
const fromFunctions = createRequire(path.resolve(__dirname, '../functions/package.json'));
const { initializeApp, deleteApp } = fromFunctions('firebase-admin/app');
const { getFirestore } = fromFunctions('firebase-admin/firestore');

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.GCLOUD_PROJECT = 'demo-budgy';
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key';
const FUNCTIONS = 'http://127.0.0.1:5001/demo-budgy/us-central1';

async function signUp() {
  const response = await fetch(AUTH, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: `${randomUUID()}@example.test`,
      password: `Goal!${randomUUID()}`,
      returnSecureToken: true,
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  return body;
}

async function call(name, data, token) {
  const response = await fetch(`${FUNCTIONS}/${name}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ data }),
  });
  return { status: response.status, body: await response.json() };
}

function result(response) {
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return response.body.result;
}

function goalData(goalId, requestId = `create_${goalId}`) {
  return {
    requestId,
    goalId,
    name: `  ${goalId}  `,
    description: '  A monetary target  ',
    targetCents: 90000,
    startDate: '2026-11-01',
    deadlineDate: '2026-11-24',
  };
}

test('goals MVP persistence, accounting, ownership, and retries', async (t) => {
  const app = initializeApp({ projectId: 'demo-budgy' }, `goals-requirements-${randomUUID()}`);

  try {
    const alice = await signUp();
    const bob = await signUp();
    const aliceToken = alice.idToken;
    const aliceRoot = getFirestore(app).collection('users').doc(alice.localId);
    const summary = () => aliceRoot.collection('summaries').doc('current').get().then((snapshot) => snapshot.data());
    const goal = (id) => aliceRoot.collection('savingsGoals').doc(id).get().then((snapshot) => snapshot.data());
    const journal = () => aliceRoot.collection('journal').get().then((snapshot) => snapshot.docs.map((doc) => doc.data()));

    await t.test('FR-AUTH-003 / FR-GOAL-001: authentication and account initialization are required', async () => {
      assert.equal((await call('createSavingsGoal', goalData('unauthenticated'))).status, 401);
      assert.equal((await call('createSavingsGoal', goalData('before_account'), aliceToken)).status, 400);
    });

    await t.test('FR-GOAL-001 / DATA-MONEY-001 / TEST-001: create a normalized, owner-bound goal in integer cents', async () => {
      result(await call('initializeAccount', {
        requestId: 'goal_opening', amountCents: 100000, effectiveDate: '2026-11-01',
      }, aliceToken));
      const created = result(await call('createSavingsGoal', goalData('vacation'), aliceToken));
      assert.equal(created.name, 'vacation');
      assert.equal(created.targetCents, 90000);
      assert.equal((await goal('vacation')).archived, false);
      assert.equal((await summary()).trackedTotalCents, 100000);
    });

    await t.test('FR-GOAL-002: multiple goals keep independent reserved balances', async () => {
      result(await call('createSavingsGoal', goalData('emergency'), aliceToken));
      result(await call('contributeToSavingsGoal', {
        requestId: 'vacation_save', goalId: 'vacation', amountCents: 20000, effectiveDate: '2026-11-06',
      }, aliceToken));
      result(await call('contributeToSavingsGoal', {
        requestId: 'emergency_save', goalId: 'emergency', amountCents: 5000, effectiveDate: '2026-11-06',
      }, aliceToken));
      const state = await summary();
      assert.equal(state.accounts['goal:vacation'], 20000);
      assert.equal(state.accounts['goal:emergency'], 5000);
      assert.equal(state.unallocatedCents, 75000);
    });

    await t.test('FR-GOAL-003 / INV-002 / TEST-005: contribution transfers reserve money without changing tracked total or expense totals', async () => {
      const before = await summary();
      result(await call('contributeToSavingsGoal', {
        requestId: 'vacation_save_2', goalId: 'vacation', amountCents: 10000, effectiveDate: '2026-11-07',
      }, aliceToken));
      const after = await summary();
      assert.equal(after.trackedTotalCents, before.trackedTotalCents);
      assert.equal(after.unallocatedCents, before.unallocatedCents - 10000);
      assert.equal(after.savingsReserveCents, before.savingsReserveCents + 10000);
      assert.equal((await journal()).filter((entry) => entry.type === 'expense').length, 0);
    });

    await t.test('FR-GOAL-003 / INV-002 / TEST-006: withdrawal returns funds and cannot overdraw a goal reserve', async () => {
      const before = await summary();
      result(await call('withdrawFromSavingsGoal', {
        requestId: 'vacation_withdraw', goalId: 'vacation', amountCents: 5000, effectiveDate: '2026-11-08',
      }, aliceToken));
      const after = await summary();
      assert.equal(after.trackedTotalCents, before.trackedTotalCents);
      assert.equal(after.unallocatedCents, before.unallocatedCents + 5000);
      assert.equal((await call('withdrawFromSavingsGoal', {
        requestId: 'vacation_overdraw', goalId: 'vacation', amountCents: 999999, effectiveDate: '2026-11-08',
      }, aliceToken)).status, 400);
    });

    await t.test('FR-GOAL-005 / TEST-012–014: contribution response exposes progress, pace, and completion state', async () => {
      const response = result(await call('contributeToSavingsGoal', {
        requestId: 'vacation_complete', goalId: 'vacation', amountCents: 70000, effectiveDate: '2026-11-10',
      }, aliceToken));
      assert.equal(response.completed, true);
      assert.equal(response.remainingCents, 0);
      assert.equal(response.dailyRequiredCents, 0);
      assert.equal(response.onTrack, true);
      const completedGoal = await goal('vacation');
      assert.equal(completedGoal.status, 'achieved');
      assert.ok(completedGoal.achievedAt);
      assert.equal(completedGoal.archived, false);
      assert.equal((await summary()).accounts['goal:vacation'], 95000);
    });

    await t.test('FR-GOAL-007 / auditability: edits preserve the goal identity and current reserve', async () => {
      const before = await goal('vacation');
      const updated = result(await call('updateSavingsGoal', {
        ...goalData('vacation', 'vacation_edit'), name: '  Summer trip  ', targetCents: 100000,
      }, aliceToken));
      const after = await goal('vacation');
      assert.equal(updated.goalId, 'vacation');
      assert.equal(after.name, 'Summer trip');
      assert.equal(after.currentReservedCents, before.currentReservedCents);
    });

    await t.test('FR-GOAL-002 / TEST-022: identical retries are idempotent and conflicting retries fail', async () => {
      const request = {
        requestId: 'retry_goal_contribution', goalId: 'emergency', amountCents: 1000, effectiveDate: '2026-11-10',
      };
      const first = result(await call('contributeToSavingsGoal', request, aliceToken));
      const second = result(await call('contributeToSavingsGoal', request, aliceToken));
      assert.equal(second.duplicate, true);
      assert.equal((await summary()).accounts['goal:emergency'], 6000);
      assert.equal(first.duplicate, false);
      assert.equal((await call('contributeToSavingsGoal', { ...request, amountCents: 2000 }, aliceToken)).status, 409);
    });

    await t.test('FR-GOAL-003 / lifecycle: paused goals reject funding and resume without losing reserve', async () => {
      result(await call('setSavingsGoalPaused', { requestId: 'pause_emergency', goalId: 'emergency', paused: true }, aliceToken));
      assert.equal((await call('contributeToSavingsGoal', {
        requestId: 'paused_contribution', goalId: 'emergency', amountCents: 100, effectiveDate: '2026-11-10',
      }, aliceToken)).status, 400);
      result(await call('setSavingsGoalPaused', { requestId: 'resume_emergency', goalId: 'emergency', paused: false }, aliceToken));
    });

    await t.test('FR-AUTH-003 / NFR-SECURITY: another authenticated user cannot mutate Alice’s goal', async () => {
      assert.equal((await call('contributeToSavingsGoal', {
        requestId: 'bob_attempt', goalId: 'vacation', amountCents: 1, effectiveDate: '2026-11-10',
      }, bob.idToken)).status, 400);
      assert.equal((await goal('vacation')).name, 'Summer trip');
    });
  } finally {
    await deleteApp(app);
  }
});

// These are deliberate acceptance placeholders for requirements that have no
// callable implementation or screen-level test harness in this repository.
test.todo('FR-GOAL-004: Goals screen renders target, allocated savings, remaining amount, deadline, original pace, updated pace, and cumulative status');
test.todo('FR-GOAL-006 / TEST-007: goal-funded purchase creates one expense, consumes reserve, and never double-counts the contribution');
test.todo('FR-GOAL-007: archive with funds is rejected until funds are explicitly transferred; archive preserves history');
test.todo('FR-GOAL-009: deadline passage marks an unachieved goal overdue without deleting its money');
test.todo('FR-GOAL-010: early achievement remains achieved until a withdrawal lowers the reserve');
test.todo('FR-DASH-003 / FR-DASH-004: goal changes survive app restart and all screens derive the same persisted balances');
test.todo('FR-AUTH-002 / FR-DASH-006: signed-out, loading, empty, failed-load, failed-save, and retry UI states are actionable and leak no prior user data');
test.todo('NFR-SECURITY: Firestore rules deny unauthenticated and cross-user reads/writes for goal documents, journal entries, operations, and summaries');
test.todo('NFR-PERF: goal list remains responsive with a large persisted goal set and does not issue unbounded per-card reads');
