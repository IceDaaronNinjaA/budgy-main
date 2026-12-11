import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { auth } from '../../config/firebase';
import { ensureUserProfile } from '../services/UserService';
import { PasswordResetModal } from '../components/PasswordResetModal';

export default function AuthScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [isRegistering, setRegistering] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showResetModal, setShowResetModal] = useState(false);

  const submit = async () => {
    if (!email.trim() || password.length < 6) {
      setError('Enter an email and a password with at least 6 characters.');
      return;
    }
    if (isRegistering && (!firstName.trim() || !lastName.trim())) {
      setError('Enter your first and last name to create an account.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (isRegistering) {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const displayName = `${firstName.trim()} ${lastName.trim()}`;
        await updateProfile(credential.user, { displayName });
        await ensureUserProfile({
          uid: credential.user.uid,
          email: credential.user.email,
          photoURL: credential.user.photoURL,
          displayName,
        });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (authError) {
      setError(authError.code === 'auth/network-request-failed'
        ? 'Budgy cannot reach Firebase Authentication. Check your internet connection, Firebase project configuration, and restart the Expo server.'
        : authError.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.logoArea}>
          <View style={styles.logoContainer}>
            <Image source={require('../../assets/images/login_page_image.svg')} style={styles.logo} />
          </View>
        </View>
        <View style={styles.card}>
          <ThemedText type="title" style={styles.title}>Welcome to Budgy</ThemedText>
          <ThemedText style={styles.subtitle}>Sign in to keep your financial records private and persistent.</ThemedText>
          {isRegistering ? (
            <View style={styles.nameRow}>
              <TextInput
                autoCapitalize="words"
                autoComplete="given-name"
                onChangeText={setFirstName}
                placeholder="First name"
                style={[styles.input, styles.nameInput]}
                value={firstName}
              />
              <TextInput
                autoCapitalize="words"
                autoComplete="family-name"
                onChangeText={setLastName}
                placeholder="Last name"
                style={[styles.input, styles.nameInput]}
                value={lastName}
              />
            </View>
          ) : null}
          <TextInput
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="Email"
            style={styles.input}
            value={email}
          />
          <TextInput
            autoCapitalize="none"
            onChangeText={setPassword}
            placeholder="Password"
            secureTextEntry
            style={styles.input}
            value={password}
          />
          {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}
          <Pressable disabled={isBusy} onPress={submit} style={styles.primaryButton}>
            {isBusy ? <ActivityIndicator color="#111827" /> : <ThemedText style={styles.primaryButtonText}>{isRegistering ? 'Create account' : 'Sign in'}</ThemedText>}
          </Pressable>
          {!isRegistering ? (
            <Pressable disabled={isBusy} onPress={() => setShowResetModal(true)} style={styles.forgotButton}>
              <ThemedText style={styles.forgotButtonText}>Forgot password?</ThemedText>
            </Pressable>
          ) : null}
          <Pressable disabled={isBusy} onPress={() => { setRegistering((current) => !current); setError(''); }} style={styles.secondaryButton}>
            <ThemedText style={styles.secondaryButtonText}>{isRegistering ? 'Already have an account? Sign in' : 'Need an account? Register'}</ThemedText>
          </Pressable>
        </View>
      </SafeAreaView>
      <PasswordResetModal
        initialEmail={email}
        onClose={() => setShowResetModal(false)}
        visible={showResetModal}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#DCEBE5' },
  safeArea: { flex: 1, justifyContent: 'flex-end' },
  card: { padding: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#FFFFFF' },
  logoArea: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  logoContainer: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  logo: { width: 146, height: 136 },
  title: { marginBottom: 10 }, subtitle: { marginBottom: 22, color: '#4B5563' }, input: { minHeight: 48, marginBottom: 14, paddingHorizontal: 14, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 12, color: '#111827', backgroundColor: '#F9FAFB' },
  nameRow: { flexDirection: 'row', gap: 10 }, nameInput: { flex: 1 },
  error: { marginBottom: 12, color: '#B91C1C' }, primaryButton: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC400' }, primaryButtonText: { color: '#111827', fontWeight: '700' }, forgotButton: { paddingVertical: 12, alignItems: 'center' }, forgotButtonText: { color: '#2563EB', fontWeight: '700' }, secondaryButton: { paddingVertical: 16, alignItems: 'center' }, secondaryButtonText: { color: '#37474F', fontWeight: '600' },
});
