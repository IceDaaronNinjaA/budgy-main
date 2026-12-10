import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { onAuthStateChanged } from 'firebase/auth';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/AppTabs';
import AuthScreen from '../screens/AuthScreen';
import { ensureDefaultCategories } from '../services/CategoryService';
import { ensureUserProfile } from '../services/UserService';
import { auth } from '../../config/firebase';
import { ThemeContextProvider } from '../context/ThemeContext';
import { useColorScheme } from '../hooks/use-color-scheme';

SplashScreen.preventAutoHideAsync();

function RootNavigation() {
  const colorScheme = useColorScheme();
  const [user, setUser] = useState(undefined);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  useEffect(() => {
    if (user?.uid) {
      ensureUserProfile(user).catch(() => {
        // The profile screen can retry and display the actual Firestore error.
      });
      ensureDefaultCategories(user.uid).catch(() => {
        // Retry when the transaction screen opens if rules are still deploying.
      });
    }
  }, [user]);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      {user === undefined ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color="#FFC531" />
        </View>
      ) : user ? (
        <AppTabs />
      ) : (
        <AuthScreen />
      )}
    </ThemeProvider>
  );
}

export default function TabLayout() {
  return (
    <ThemeContextProvider>
      <RootNavigation />
    </ThemeContextProvider>
  );
}
