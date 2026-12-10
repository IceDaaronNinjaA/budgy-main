import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';

import { auth, db } from '../../config/firebase';

function makeRequestId(type) {
  return `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function addTransaction(transaction) {
  if (!auth.currentUser?.uid) {
    throw new Error('You must be signed in to add a transaction.');
  }

  if (!Number.isInteger(transaction.amount) || transaction.amount <= 0) {
    throw new Error('Transaction amount must be a positive integer number of cents.');
  }

  if (!transaction.description?.trim()) {
    throw new Error('Enter a name for this transaction.');
  }

  const userId = auth.currentUser.uid;
  const document = {
    userId,
    requestId: makeRequestId(transaction.type),
    eventType: transaction.type,
    amountCents: transaction.amount,
    effectiveDate: transaction.date,
    sourceKey: transaction.type === 'expense' ? 'unallocated' : null,
    categoryId: transaction.categoryId ?? null,
    description: transaction.description.trim(),
    schemaVersion: 1,
    status: 'active',
    createdAt: serverTimestamp(),
  };
  const result = await addDoc(collection(db, 'transactions'), document);

  return {
    id: result.id,
    ...document,
  };
}

export async function getTransactions(userId) {
  const authenticatedUserId = auth.currentUser?.uid;
  if (!authenticatedUserId || !userId || authenticatedUserId !== userId) {
    return [];
  }

  const readSafely = async (reference) => {
    try {
      return { snapshot: await getDocs(reference), error: null };
    } catch (error) {
      return { snapshot: { docs: [] }, error };
    }
  };
  const legacyTransactionsRef = collection(db, 'transactions');
  const legacyQuery = query(legacyTransactionsRef, where('userId', '==', authenticatedUserId));
  const ownedTransactionsRef = collection(db, 'users', authenticatedUserId, 'transactions');
  const journalRef = collection(db, 'users', authenticatedUserId, 'journal');
  const [legacyRead, ownedRead, journalRead] = await Promise.all([
    readSafely(legacyQuery),
    readSafely(ownedTransactionsRef),
    readSafely(journalRef),
  ]);
  if ([legacyRead, ownedRead, journalRead].every((read) => read.error)) {
    throw new Error(`Unable to read your transactions from Firestore: ${legacyRead.error.message}`);
  }
  const legacySnapshot = legacyRead.snapshot;
  const ownedSnapshot = ownedRead.snapshot;
  const journalSnapshot = journalRead.snapshot;

  const documents = [
    ...legacySnapshot.docs.map((document) => ({ document, source: 'legacy' })),
    ...ownedSnapshot.docs.map((document) => ({ document, source: 'owned' })),
    ...journalSnapshot.docs
      .filter((document) => ['income', 'expense'].includes(document.data().eventType))
      .map((document) => ({ document, source: 'journal' })),
  ];
  const seen = new Set();

  return documents
    .map(({ document, source }) => {
      const data = document.data();
      const identity = data.requestId ?? data.eventId ?? `${source}:${document.id}`;
      if (seen.has(identity)) return null;
      seen.add(identity);
      const rawDate = data.effectiveDate ?? data.date;
      const effectiveDate = typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawDate)
        ? rawDate.slice(0, 10)
        : rawDate;
      return {
        id: document.id,
        ...data,
        effectiveDate,
        amount: data.amountCents,
        date: effectiveDate,
        type: data.eventType ?? data.type,
      };
    })
    .filter(Boolean)
    .sort((first, second) => (second.date ?? '').localeCompare(first.date ?? ''));
}

export async function getAccountSummary() {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in to read spending data.');
  const snapshot = await getDoc(doc(db, 'users', uid, 'summaries', 'current'));
  if (snapshot.exists()) return snapshot.data();

  // Spark-plan fallback: derive the display summary from the owner-scoped
  // transaction and savings-goal records when Cloud Functions have not been
  // enabled for the project.
  const [transactions, goalsSnapshot] = await Promise.all([
    getTransactions(uid),
    getDocs(collection(db, 'users', uid, 'savingsGoals')),
  ]);
  const trackedTotalCents = transactions.reduce((total, transaction) => {
    const amount = Number.isSafeInteger(transaction.amountCents) ? transaction.amountCents : 0;
    const type = transaction.eventType ?? transaction.type;
    return type === 'income' ? total + amount : type === 'expense' ? total - amount : total;
  }, 0);
  const savingsReserveCents = goalsSnapshot.docs.reduce((total, goalSnapshot) => {
    const goal = goalSnapshot.data();
    const saved = goal.archived === true ? 0 : goal.currentReservedCents ?? 0;
    return total + (Number.isSafeInteger(saved) ? saved : 0);
  }, 0);
  return {
    trackedTotalCents,
    unallocatedCents: trackedTotalCents - savingsReserveCents,
    budgetReserveCents: 0,
    billReserveCents: 0,
    savingsReserveCents,
  };
}
