import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';

import { auth } from '../../config/firebase';
import { subscribeToUserPet } from '../services/PetService';

export function usePet() {
  const [pet, setPet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let unsubscribePet = () => {};
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      unsubscribePet();
      if (!user) {
        setPet(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      unsubscribePet = subscribeToUserPet(
        (nextPet) => { setPet(nextPet); setError(''); setLoading(false); },
        (petError) => { setError(petError.message || 'Unable to load companion.'); setLoading(false); },
      );
    });
    return () => { unsubscribePet(); unsubscribeAuth(); };
  }, []);

  return { pet, loading, error };
}
