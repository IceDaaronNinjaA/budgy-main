import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayNumber, savingsProgress } from '../src/domain/SavingsCalculations.js';

// These tests are intentionally focused on the monetary-goal contract in
// BUDGY_REQUIREMENTS.md §8. They do not use Firebase or the Goals screen.

test('FR-GOAL-001 / TEST-012: deadline and pace use inclusive calendar days', () => {
  const progress = savingsProgress({
    targetCents: 90000,
    savedCents: 0,
    startDate: '2026-11-01',
    deadlineDate: '2026-11-24',
    asOfDate: '2026-11-01',
  });

  assert.equal(progress.daysRemaining, 24);
  assert.equal(progress.dailyRequiredCents, 3750);
  assert.equal(progress.scheduledCents, 3750);
});

test('§4.4 / TEST-021: date arithmetic handles leap days and rejects invalid dates', () => {
  assert.equal(dayNumber('2028-03-01') - dayNumber('2028-02-28'), 2);
  assert.throws(() => dayNumber('2027-02-29'), RangeError);
  assert.throws(() => dayNumber('2026-2-01'), TypeError);
  assert.throws(() => savingsProgress({
    targetCents: 1000,
    savedCents: 0,
    startDate: '2026-11-10',
    deadlineDate: '2026-11-09',
    asOfDate: '2026-11-10',
  }), /Deadline cannot precede/);
});

test('FR-GOAL-004 / TEST-013: updated pace is remaining cents divided by dates remaining', () => {
  const progress = savingsProgress({
    targetCents: 90000,
    savedCents: 15000,
    startDate: '2026-11-01',
    deadlineDate: '2026-11-24',
    asOfDate: '2026-11-10',
  });

  assert.equal(progress.remainingCents, 75000);
  assert.equal(progress.daysRemaining, 15);
  assert.equal(progress.dailyRequiredCents, 5000);
  assert.equal(progress.scheduledCents, 37500);
  assert.equal(progress.onTrack, false);
});

test('FR-GOAL-004 / §8.2: on-track status compares cumulative progress, not daily deposits', () => {
  const progress = savingsProgress({
    targetCents: 90000,
    savedCents: 45000,
    startDate: '2026-11-01',
    deadlineDate: '2026-11-24',
    asOfDate: '2026-11-10',
  });

  assert.equal(progress.scheduledCents, 37500);
  assert.equal(progress.onTrack, true);
});

test('FR-GOAL-005 / TEST-014: achieving early stops the required pace and remains complete', () => {
  const progress = savingsProgress({
    targetCents: 90000,
    savedCents: 90000,
    startDate: '2026-11-01',
    deadlineDate: '2026-11-24',
    asOfDate: '2026-11-10',
  });

  assert.equal(progress.completed, true);
  assert.equal(progress.remainingCents, 0);
  assert.equal(progress.dailyRequiredCents, 0);
  assert.equal(progress.onTrack, true);
});

test('FR-GOAL-009 / §8.2: an unmet goal after its deadline is overdue and has no daily pace', () => {
  const progress = savingsProgress({
    targetCents: 10000,
    savedCents: 100,
    startDate: '2026-11-01',
    deadlineDate: '2026-11-10',
    asOfDate: '2026-11-11',
  });

  assert.equal(progress.overdue, true);
  assert.equal(progress.daysRemaining, 0);
  assert.equal(progress.dailyRequiredCents, null);
  assert.equal(progress.remainingCents, 9900);
});

test('DATA-MONEY-001: goal amounts are integer cents and invalid money is rejected', () => {
  for (const targetCents of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => savingsProgress({
      targetCents,
      savedCents: 0,
      startDate: '2026-11-01',
      deadlineDate: '2026-11-24',
      asOfDate: '2026-11-01',
    }));
  }

  assert.throws(() => savingsProgress({
    targetCents: 1000,
    savedCents: -1,
    startDate: '2026-11-01',
    deadlineDate: '2026-11-24',
    asOfDate: '2026-11-01',
  }));
});

test('§8.2: progress never reports a negative remaining amount or divides by zero', () => {
  const progress = savingsProgress({
    targetCents: 1000,
    savedCents: 2000,
    startDate: '2026-11-01',
    deadlineDate: '2026-11-01',
    asOfDate: '2026-11-02',
  });

  assert.equal(progress.remainingCents, 0);
  assert.equal(progress.dailyRequiredCents, 0);
  assert.equal(progress.completed, true);
  assert.equal(progress.overdue, false);
});

// The following requirements need a deliberate data-contract extension before
// they can become executable assertions against the current calculator.
test.todo('§8.2 / DATA-MONEY-001: calculate original pace and cumulative schedule from initialReservedCents (S), not only targetCents');
test.todo('§8.2: round displayed daily pace upward to cents while comparing exact integer cross-products');
test.todo('§8.2: expose provisional first-day status without penalizing an in-progress local day');
test.todo('§4.4: evaluate dates in the authenticated user time zone across DST boundaries');
