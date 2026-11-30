import { useColorScheme as useRNColorScheme } from 'react-native';
import { useThemeContext } from '../context/ThemeContext';

export function useColorScheme() {
  const rnScheme = useRNColorScheme();
  try {
    const context = useThemeContext();
    if (context && context.colorScheme) {
      return context.colorScheme;
    }
  } catch {
    // Fallback if rendered outside ThemeContextProvider
  }
  return rnScheme || 'light';
}
