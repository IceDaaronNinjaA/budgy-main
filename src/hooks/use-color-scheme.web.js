import { useEffect, useState } from 'react';
import { useColorScheme as useRNColorScheme } from 'react-native';
import { useThemeContext } from '../context/ThemeContext';

export function useColorScheme() {
  const [hasHydrated, setHasHydrated] = useState(false);
  const rnScheme = useRNColorScheme();

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  try {
    const context = useThemeContext();
    if (context && context.colorScheme) {
      return context.colorScheme;
    }
  } catch {
    // Fallback if rendered outside ThemeContextProvider
  }

  if (hasHydrated) {
    return rnScheme || 'light';
  }
  return 'light';
}
