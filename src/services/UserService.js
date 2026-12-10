import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { updateProfile } from 'firebase/auth';

import { auth, db, storage } from '../../config/firebase';

const usersCollection = 'users';

export async function ensureUserProfile(user = auth.currentUser) {
  if (!user?.uid) throw new Error('You must be signed in to initialize your profile.');

  const userReference = doc(db, usersCollection, user.uid);
  const snapshot = await getDoc(userReference);
  const deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const existing = snapshot.exists() ? snapshot.data() : {};
  const profile = {
    displayName: existing.displayName || user.displayName || user.email?.split('@')[0] || 'Budgy Member',
    email: user.email || existing.email || '',
    photoURL: existing.photoURL ?? user.photoURL ?? null,
    currency: existing.currency || 'USD',
    timeZone: existing.timeZone || deviceTimeZone,
    onboardingComplete: existing.onboardingComplete ?? false,
    schemaVersion: existing.schemaVersion || 1,
    updatedAt: serverTimestamp(),
    ...(snapshot.exists() ? {} : { createdAt: serverTimestamp() }),
  };

  await setDoc(userReference, profile, { merge: true });
  return { id: user.uid, ...existing, ...profile };
}

export async function getUserProfile(userId) {
  if (!userId) return null;
  let data = {};

  try {
    const snapshot = await getDoc(doc(db, usersCollection, userId));
    if (snapshot.exists()) {
      data = snapshot.data();
    }
  } catch {
    // Fallback to Firebase Auth user metadata if Firestore query fails
  }

  const user = auth.currentUser;
  const deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  return {
    id: userId,
    displayName: data.displayName || user?.displayName || user?.email?.split('@')[0] || 'Budgy Member',
    email: data.email || user?.email || '',
    photoURL: data.photoURL || user?.photoURL || null,
    currency: data.currency || 'USD',
    timeZone: data.timeZone || deviceTimeZone,
    preferences: {
      budgetAlerts: true,
      billReminders: true,
      weeklySummary: false,
      ...(data.preferences || {}),
    },
    ...data,
  };
}

export async function saveUserProfile(userId, profile) {
  if (!userId) throw new Error('User ID required to save profile');

  // 1. Update Firebase Auth user profile (displayName & photoURL)
  if (auth.currentUser && (profile.displayName !== undefined || profile.photoURL !== undefined)) {
    try {
      await updateProfile(auth.currentUser, {
        ...(profile.displayName !== undefined && { displayName: profile.displayName }),
        ...(profile.photoURL !== undefined && { photoURL: profile.photoURL }),
      });
    } catch {
      // Non-blocking auth profile warning
    }
  }

  // 2. Persist profile document to Firestore users/{uid}
  try {
    const userReference = doc(db, usersCollection, userId);
    const payload = {
      ...profile,
      updatedAt: serverTimestamp(),
    };
    await setDoc(userReference, payload, { merge: true });
  } catch {
    // Non-blocking Firestore save warning
  }

  return getUserProfile(userId);
}

export async function uploadProfilePicture(userId, imageUri) {
  if (!userId || !imageUri) throw new Error('Invalid user or image');

  let photoURL = null;

  try {
    const response = await fetch(imageUri);
    const blob = await response.blob();
    const storageRef = ref(storage, `users/${userId}/profile/avatar_${Date.now()}.jpg`);
    await uploadBytes(storageRef, blob);
    photoURL = await getDownloadURL(storageRef);
  } catch {
    // Fallback to storing local/data URI if Cloud Storage bucket is unconfigured
    photoURL = imageUri;
  }

  await saveUserProfile(userId, { photoURL });
  return photoURL;
}

export async function deleteProfilePicture(userId) {
  if (!userId) return;

  try {
    const storageRef = ref(storage, `users/${userId}/profile/avatar.jpg`);
    await deleteObject(storageRef);
  } catch {
    // Ignore storage deletion missing error
  }

  await saveUserProfile(userId, { photoURL: null });
}
