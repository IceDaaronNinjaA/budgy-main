import { collection, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, where } from 'firebase/firestore';

import { auth, db } from '../../config/firebase';

function requireUser() {
  if (!auth.currentUser) throw new Error('You must be signed in to manage savings goals.');
  return auth.currentUser;
}

function makeRequestId(kind, goalId) {
  return `${kind}-${goalId}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    .replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 90);
}

async function getFallbackBalance(uid) {
  const userReference = doc(db, 'users', uid);
  const [rootTransactions, ownedTransactions, goals] = await Promise.all([
    getDocs(query(collection(db, 'transactions'), where('userId', '==', uid))),
    getDocs(collection(userReference, 'transactions')),
    getDocs(collection(userReference, 'savingsGoals')),
  ]);
  const seen = new Set();
  let trackedTotalCents = 0;
  [...rootTransactions.docs, ...ownedTransactions.docs].forEach((snapshot) => {
    const data = snapshot.data();
    const identity = data.requestId ?? snapshot.id;
    if (seen.has(identity)) return;
    seen.add(identity);
    const amount = Number.isSafeInteger(data.amountCents) ? data.amountCents : 0;
    if (data.eventType === 'income') trackedTotalCents += amount;
    if (data.eventType === 'expense') trackedTotalCents -= amount;
  });
  const reservedCents = goals.docs.reduce((total, snapshot) => {
    const saved = snapshot.data().archived === true ? 0 : snapshot.data().currentReservedCents ?? 0;
    return total + (Number.isSafeInteger(saved) ? saved : 0);
  }, 0);
  return { trackedTotalCents, unallocatedCents: trackedTotalCents - reservedCents };
}

export async function contributeToSavingsGoal(goalId, amountCents, effectiveDate = new Date().toISOString().slice(0, 10)) {
  const user = requireUser();
  if (!goalId || !Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error('Contribution must be positive cents.');
  const operationId = makeRequestId('contribute', goalId);
  const base = doc(db, 'users', user.uid);
  const goalReference = doc(collection(base, 'savingsGoals'), goalId);
  const operationReference = doc(collection(base, 'goalOperations'), operationId);
  const summaryReference = doc(collection(base, 'summaries'), 'current');
  const journalReference = doc(collection(base, 'journal'), operationId);
  const summaryBeforeTransaction = await getDoc(summaryReference);
  const fallbackBalance = summaryBeforeTransaction.exists() ? null : await getFallbackBalance(user.uid);

  return runTransaction(db, async (transaction) => {
    const [goalSnapshot, operationSnapshot, summarySnapshot] = await Promise.all([
      transaction.get(goalReference),
      transaction.get(operationReference),
      transaction.get(summaryReference),
    ]);
    if (operationSnapshot.exists()) return { ...operationSnapshot.data(), duplicate: true };
    if (!goalSnapshot.exists()) throw new Error('Savings goal not found.');
    const goal = goalSnapshot.data();
    if (goal.archived) throw new Error('Goal is archived.');
    if (goal.paused) throw new Error('Goal is paused.');

    const summary = summarySnapshot.exists() ? summarySnapshot.data() : null;
    const accounts = summary
      ? { ...(summary.accounts ?? { unallocated: summary.unallocatedCents ?? 0 }) }
      : { unallocated: fallbackBalance?.unallocatedCents ?? 0 };
    const unallocatedCents = accounts.unallocated ?? summary?.unallocatedCents ?? 0;
    const reserveKey = `goal:${goalId}`;
    const savedCents = accounts[reserveKey] ?? goal.currentReservedCents ?? 0;
    if (!Number.isSafeInteger(unallocatedCents) || unallocatedCents < amountCents) {
      throw new Error('There is not enough unallocated money for this contribution.');
    }
    if (!Number.isSafeInteger(savedCents) || savedCents < 0) throw new Error('Goal reserve is inconsistent.');

    const nextAccounts = {
      ...accounts,
      unallocated: unallocatedCents - amountCents,
      [reserveKey]: savedCents + amountCents,
    };
    const nextSavedCents = nextAccounts[reserveKey];
    const completedNow = (goal.status !== 'achieved') && nextSavedCents >= goal.targetCents;
    const event = {
      eventId: operationId,
      requestId: operationId,
      eventType: 'allocate',
      amountCents,
      effectiveDate,
      postings: [
        { accountKey: 'unallocated', deltaCents: -amountCents },
        { accountKey: reserveKey, deltaCents: amountCents },
      ],
      goalId,
      schemaVersion: 1,
      createdAt: serverTimestamp(),
    };
    const operation = {
      operationId,
      goalId,
      kind: 'contribute',
      amountCents,
      resultingReservedCents: nextSavedCents,
      schemaVersion: 1,
      createdAt: serverTimestamp(),
    };
    const nextSummary = summary ? {
      ...summary,
      accounts: nextAccounts,
      unallocatedCents: unallocatedCents - amountCents,
      savingsReserveCents: (summary.savingsReserveCents ?? 0) + amountCents,
        trackedTotalCents: summary.trackedTotalCents ?? unallocatedCents + (summary.savingsReserveCents ?? 0),
        lastEventId: operationId,
        updatedAt: serverTimestamp(),
    } : { accounts: nextAccounts, unallocatedCents: unallocatedCents - amountCents };

    transaction.set(operationReference, operation);
    transaction.update(goalReference, {
      currentReservedCents: nextSavedCents,
      lastOperationId: operationId,
      status: nextSavedCents >= goal.targetCents ? 'achieved' : 'active',
      ...(completedNow ? { achievedAt: serverTimestamp() } : {}),
      updatedAt: serverTimestamp(),
    });
    if (summary) {
      transaction.update(summaryReference, nextSummary);
      transaction.set(journalReference, event);
    }
    return {
      goalId,
      amountCents,
      savedCents: nextSavedCents,
      completedNow,
      deadlineDate: goal.deadlineDate,
      trackedTotalCents: nextSummary.trackedTotalCents ?? fallbackBalance?.trackedTotalCents ?? 0,
      unallocatedCents: nextSummary.unallocatedCents,
      duplicate: false,
    };
  });
}

export async function getUserGoals() {
  return getGoals({ activeOnly: true });
}

export async function getCompletedSavingsGoals() {
  return getGoals({ completedOnly: true });
}

async function getGoals({ activeOnly = false, completedOnly = false } = {}) {
  const user = requireUser();
  const snapshot = await getDocs(collection(db, 'users', user.uid, 'savingsGoals'));
  return snapshot.docs.filter((item) => {
    const goal = item.data();
    if (goal.archived === true) return false;
    if (activeOnly) return goal.status !== 'achieved' && goal.status !== 'fulfilled';
    if (completedOnly) return goal.status === 'achieved' || goal.status === 'fulfilled';
    return true;
  }).map((item) => {
    const goal = item.data();
    return { id: item.id, ...goal, savedCents: goal.currentReservedCents ?? 0 };
  }).sort((first, second) => first.deadlineDate.localeCompare(second.deadlineDate));
}

export async function createSavingsGoal(data) {
  const user = requireUser();
  const goalReference = doc(db, 'users', user.uid, 'savingsGoals', data.goalId);
  const goal = {
    goalId: data.goalId,
    name: data.name.trim(),
    ...(data.description?.trim() ? { description: data.description.trim() } : {}),
    targetCents: data.targetCents,
    startDate: data.startDate,
    deadlineDate: data.deadlineDate,
    initialReservedCents: 0,
    currentReservedCents: 0,
    lastOperationId: '',
    status: 'active',
    paused: false,
    archived: false,
    schemaVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  return runTransaction(db, async (transaction) => {
    const existing = await transaction.get(goalReference);
    if (existing.exists()) return { id: existing.id, ...existing.data(), duplicate: true };
    transaction.set(goalReference, goal);
    return { id: data.goalId, ...goal, savedCents: 0, duplicate: false };
  });
}

export async function updateSavingsGoal(data) {
  const user = requireUser();
  const goalReference = doc(db, 'users', user.uid, 'savingsGoals', data.goalId);
  return runTransaction(db, async (transaction) => {
    const existing = await transaction.get(goalReference);
    if (!existing.exists()) throw new Error('Savings goal not found.');
    const current = existing.data();
    const updated = {
      ...current,
      name: data.name.trim(),
      ...(data.description?.trim() ? { description: data.description.trim() } : {}),
      targetCents: data.targetCents,
      startDate: data.startDate,
      deadlineDate: data.deadlineDate,
      status: (current.currentReservedCents ?? 0) >= data.targetCents ? 'achieved' : 'active',
      updatedAt: serverTimestamp(),
    };
    transaction.update(goalReference, updated);
    return { id: existing.id, ...updated, savedCents: current.currentReservedCents ?? 0 };
  });
}

export async function deleteSavingsGoal(goalId) {
  const user = requireUser();
  if (!goalId) throw new Error('Savings goal ID is required.');
  const operationId = makeRequestId('delete', goalId);
  const base = doc(db, 'users', user.uid);
  const goalReference = doc(db, 'users', user.uid, 'savingsGoals', goalId);
  const operationReference = doc(collection(base, 'goalOperations'), operationId);
  const summaryReference = doc(collection(base, 'summaries'), 'current');

  return runTransaction(db, async (transaction) => {
    const [existing, summarySnapshot] = await Promise.all([
      transaction.get(goalReference),
      transaction.get(summaryReference),
    ]);
    if (!existing.exists()) throw new Error('Savings goal not found.');

    const current = existing.data();
    const summary = summarySnapshot.exists() ? summarySnapshot.data() : null;
    const reserveKey = `goal:${goalId}`;
    const accounts = summary
      ? { ...(summary.accounts ?? { unallocated: summary.unallocatedCents ?? 0 }) }
      : null;
    const reservedCents = accounts?.[reserveKey] ?? current.currentReservedCents ?? 0;
    if (!Number.isSafeInteger(reservedCents) || reservedCents < 0) {
      throw new Error('Goal reserve is inconsistent.');
    }

    if (summary && reservedCents > 0) {
      const unallocatedCents = accounts.unallocated ?? summary.unallocatedCents ?? 0;
      if (!Number.isSafeInteger(unallocatedCents)) throw new Error('Unallocated balance is inconsistent.');
      const nextUnallocatedCents = unallocatedCents + reservedCents;
      const nextAccounts = { ...accounts, unallocated: nextUnallocatedCents, [reserveKey]: 0 };
      const nextSavingsReserveCents = (summary.savingsReserveCents ?? 0) - reservedCents;
      if (nextSavingsReserveCents < 0) throw new Error('Savings reserve is inconsistent.');

      transaction.update(summaryReference, {
        ...summary,
        accounts: nextAccounts,
        unallocatedCents: nextUnallocatedCents,
        savingsReserveCents: nextSavingsReserveCents,
        trackedTotalCents: summary.trackedTotalCents,
        lastEventId: operationId,
        updatedAt: serverTimestamp(),
      });
      transaction.set(operationReference, {
        operationId,
        goalId,
        kind: 'delete',
        amountCents: reservedCents,
        resultingReservedCents: 0,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
      });
    }

    transaction.delete(goalReference);
    return { id: existing.id, goalId, releasedCents: reservedCents, deleted: true };
  });
}
