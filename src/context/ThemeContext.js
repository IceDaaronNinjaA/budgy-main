import { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme as useRNColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_STORAGE_KEY = 'budgy_theme_mode';

const ThemeContext = createContext({
  themeMode: 'system', // 'system' | 'light' | 'dark'
  colorScheme: 'light', // 'light' | 'dark'
  setThemeMode: () => {},
});

export function ThemeContextProvider({ children }) {
  const systemColorScheme = useRNColorScheme() || 'light';
  const [themeMode, setThemeModeState] = useState('system');

  // Load saved theme preference on mount
  useEffect(() => {
    async function loadTheme() {
      try {
        const saved = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setThemeModeState(saved);
        }
      } catch {
        // Fallback to system default if storage fails
      }
    }
    loadTheme();
  }, []);

  const setThemeMode = async (mode) => {
    if (mode !== 'system' && mode !== 'light' && mode !== 'dark') return;
    setThemeModeState(mode);
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Non-blocking storage error
    }
  };

  const activeColorScheme =
    themeMode === 'system'
      ? systemColorScheme === 'dark'
        ? 'dark'
        : 'light'
      : themeMode;

  return (
    <ThemeContext.Provider
      value={{
        themeMode,
        colorScheme: activeColorScheme,
        setThemeMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeContext() {
  return useContext(ThemeContext);
}
