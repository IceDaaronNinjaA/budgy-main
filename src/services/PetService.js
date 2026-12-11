import { collection, doc, getDoc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';

import { auth, db } from '../../config/firebase';
import {
  applyGoalCompletion,
  createInitialPet,
  PET_RULES_VERSION,
  classifyGoalCompletion,
} from '../domain/PetCalculations';

function requireUser() {
  if (!auth.currentUser) throw new Error('You must be signed in to manage your pet.');
  return auth.currentUser;
}

const petReference = (uid) => doc(db, 'users', uid, 'pets', 'main');

export async function getUserPet() {
  const user = requireUser();
  const snapshot = await getDoc(petReference(user.uid));
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

export function subscribeToUserPet(onChange, onError) {
  const user = requireUser();
  return onSnapshot(
    petReference(user.uid),
    (snapshot) => onChange(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null),
    onError,
  );
}

export async function choosePet(speciesLine) {
  const user = requireUser();
  if (!['ears', 'slime'].includes(speciesLine)) throw new Error('Choose Ears or Slime.');
  const reference = petReference(user.uid);
  const initialPet = createInitialPet(speciesLine);
  return runTransaction(db, async (transaction) => {
    const existing = await transaction.get(reference);
    if (existing.exists() && existing.data().status !== 'left') {
      return { id: existing.id, ...existing.data(), duplicate: true };
    }
    const pet = {
      ...initialPet,
      ...(existing.exists() ? {
        lifeNumber: (existing.data().lifeNumber ?? 1) + 1,
        previousForm: existing.data().form,
        createdAt: existing.data().createdAt,
      } : { lifeNumber: 1 }),
      ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    };
    transaction.set(reference, pet);
    return { id: reference.id, ...pet, duplicate: false };
  });
}

export async function recordSavingsGoalCompletion({ goalId, completionDate, deadlineDate }) {
  const user = requireUser();
  if (!goalId || !completionDate || !deadlineDate) throw new Error('Goal completion details are required.');
  const timing = classifyGoalCompletion(completionDate, deadlineDate);
  const awardId = `goal_completion-${goalId}`;
  const reference = petReference(user.uid);
  const awardReference = doc(collection(db, 'users', user.uid, 'petAwards'), awardId);

  return runTransaction(db, async (transaction) => {
    const [petSnapshot, awardSnapshot] = await Promise.all([
      transaction.get(reference),
      transaction.get(awardReference),
    ]);
    if (awardSnapshot.exists()) return { ...awardSnapshot.data(), duplicate: true };
    if (!petSnapshot.exists()) return { skipped: true, reason: 'pet_not_selected' };

    const currentPet = { id: petSnapshot.id, ...petSnapshot.data() };
    if (currentPet.status === 'left') return { skipped: true, reason: 'pet_left' };
    const nextPet = applyGoalCompletion(currentPet, timing);
    const nextPetData = Object.fromEntries(Object.entries(nextPet).filter(([key]) => key !== 'id'));
    const award = {
      awardId,
      kind: 'goal_completion',
      sourceId: goalId,
      completionTiming: timing,
      xpDelta: nextPet.xpTotal - (currentPet.xpTotal ?? 0),
      friendshipDelta: nextPet.friendship - (currentPet.friendship ?? 0),
      rulesVersion: PET_RULES_VERSION,
      awardedAt: serverTimestamp(),
    };
    transaction.set(awardReference, award);
    transaction.update(reference, { ...nextPetData, updatedAt: serverTimestamp() });
    return { ...nextPet, award, duplicate: false };
  });
}
