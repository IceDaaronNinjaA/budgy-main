import { sendPasswordResetEmail } from 'firebase/auth';

import { auth } from '../../config/firebase';

export function normalizeEmail(value) {
  return value.trim().toLowerCase();
}

export async function requestPasswordReset(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail || !/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
    throw new Error('Enter a valid email address.');
  }

  try {
    await sendPasswordResetEmail(auth, normalizedEmail);
  } catch (error) {
    if (error.code === 'auth/invalid-email') {
      throw new Error('Enter a valid email address.');
    }
    if (error.code === 'auth/network-request-failed') {
      throw new Error('Budgy could not reach Firebase Authentication. Check your internet connection and try again.');
    }
    // Keep account existence private while still giving the user a useful next step.
    if (error.code === 'auth/user-not-found') return;
    throw new Error('We could not send the reset email right now. Please try again.');
  }
}
