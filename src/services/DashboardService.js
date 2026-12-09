import { collection, doc, getDoc, getDocs } from 'firebase/firestore';

import { auth, db } from '../../config/firebase';
import { getAccountSummary, getTransactions } from './TransactionService';
import { getUserGoals } from './SavingsGoalService';

async function getOpenBudgetPeriods(uid) {
  const rulesSnapshot = await getDocs(collection(db, 'users', uid, 'budgetRules'));
  const periodReferences = rulesSnapshot.docs
    .map((item) => item.data().openPeriodId)
    .filter(Boolean)
    .map((periodId) => doc(db, 'users', uid, 'budgetPeriods', periodId));
  const periodSnapshots = await Promise.all(periodReferences.map((reference) => getDoc(reference)));
  return periodSnapshots.filter((item) => item.exists()).map((item) => item.data());
}

export async function getDashboardData() {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in to read dashboard data.');

  const [transactions, summary, budgetPeriods, goals] = await Promise.all([
    getTransactions(uid),
    getAccountSummary(),
    getOpenBudgetPeriods(uid).catch(() => []),
    getUserGoals().catch(() => []),
  ]);

  return { transactions, summary, budgetPeriods, goals };
}
