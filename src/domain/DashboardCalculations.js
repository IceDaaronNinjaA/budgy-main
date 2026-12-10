import { incomeSummary, isActualExpense, isActualIncome, spendingSummary } from './SpendingCalculations.js';

function centsOf(value) {
  return Number.isSafeInteger(value) ? value : 0;
}

function monthRange(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const lastDay = new Date(year, date.getMonth() + 1, 0).getDate();
  return {
    key: `${year}-${month}`,
    label: new Intl.DateTimeFormat('en-US', { month: 'long' }).format(date),
    startDate: `${year}-${month}-01`,
    endDate: `${year}-${month}-${String(lastDay).padStart(2, '0')}`,
  };
}

function accountValue(summary, key) {
  if (Number.isSafeInteger(summary?.[key])) return summary[key];
  if (Number.isSafeInteger(summary?.accounts?.[key])) return summary.accounts[key];
  return 0;
}

export function calculateDashboard({ transactions = [], summary = null, budgetPeriods = [], goals = [] } = {}, date = new Date()) {
  const period = monthRange(date);
  const safeTransactions = Array.isArray(transactions) ? transactions : [];
  const expenses = safeTransactions.filter(isActualExpense);
  const income = safeTransactions.filter(isActualIncome);
  const spending = spendingSummary(expenses, period);
  const gains = incomeSummary(income, period);
  const derivedTrackedTotalCents = income.reduce((total, transaction) => total + centsOf(transaction.amountCents ?? transaction.amount), 0)
    - expenses.reduce((total, transaction) => total + centsOf(transaction.amountCents ?? transaction.amount), 0);
  const activeGoals = (Array.isArray(goals) ? goals : []).filter((goal) => goal?.archived !== true);
  const derivedSavingsReserveCents = activeGoals.reduce((total, goal) => total + centsOf(goal?.currentReservedCents ?? goal?.savedCents), 0);
  const hasAuthoritativeSummary = Number.isSafeInteger(summary?.trackedTotalCents)
    || Number.isSafeInteger(summary?.accounts?.unallocated);
  const openBudgets = (Array.isArray(budgetPeriods) ? budgetPeriods : [])
    .filter((item) => item?.status === 'open')
    .reduce((result, item) => ({
      limitCents: result.limitCents + centsOf(item.limitCents),
      spentCents: result.spentCents + centsOf(item.spentCents),
    }), { limitCents: 0, spentCents: 0 });
  const remainingCents = openBudgets.limitCents - openBudgets.spentCents;
  const percentLeft = openBudgets.limitCents > 0
    ? Math.max(0, Math.min(100, Math.round((remainingCents / openBudgets.limitCents) * 100)))
    : 0;
  const derivedUnallocatedCents = derivedTrackedTotalCents - derivedSavingsReserveCents;

  return {
    period,
    trackedTotalCents: hasAuthoritativeSummary ? accountValue(summary, 'trackedTotalCents') : derivedTrackedTotalCents,
    unallocatedCents: hasAuthoritativeSummary ? accountValue(summary, 'unallocatedCents') : derivedUnallocatedCents,
    budgetReserveCents: accountValue(summary, 'budgetReserveCents'),
    billReserveCents: accountValue(summary, 'billReserveCents'),
    savingsReserveCents: hasAuthoritativeSummary ? accountValue(summary, 'savingsReserveCents') : derivedSavingsReserveCents,
    monthlyIncomeCents: gains.totalCents,
    monthlyExpenseCents: spending.totalCents,
    budget: { ...openBudgets, remainingCents, percentLeft },
    primaryGoal: activeGoals[0] ?? null,
  };
}

export function formatDashboardMoney(cents) {
  const amount = centsOf(cents) / 100;
  const sign = amount < 0 ? '-' : '';
  return `${sign}$${Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
