import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateDashboard, formatDashboardMoney } from '../src/domain/DashboardCalculations.js';

test('dashboard calculates current-month income and expenses from cents', () => {
  const result = calculateDashboard({
    transactions: [
      { eventType: 'income', amountCents: 200000, effectiveDate: '2026-12-02' },
      { eventType: 'expense', amountCents: 3500, effectiveDate: '2026-12-03', status: 'active' },
      { eventType: 'expense', amountCents: 9000, effectiveDate: '2026-11-30', status: 'active' },
    ],
  }, new Date('2026-12-07T12:00:00Z'));

  assert.equal(result.monthlyIncomeCents, 200000);
  assert.equal(result.monthlyExpenseCents, 3500);
  assert.equal(formatDashboardMoney(result.monthlyIncomeCents), '$2,000.00');
  assert.equal(formatDashboardMoney(result.monthlyExpenseCents), '$35.00');
});

test('dashboard derives available and tracked balance when no summary exists', () => {
  const result = calculateDashboard({
    transactions: [
      { eventType: 'income', amountCents: 200000, effectiveDate: '2026-12-02' },
      { eventType: 'expense', amountCents: 3500, effectiveDate: '2026-12-03', status: 'active' },
    ],
  }, new Date('2026-12-07T12:00:00Z'));

  assert.equal(result.trackedTotalCents, 196500);
  assert.equal(result.unallocatedCents, 196500);
});
