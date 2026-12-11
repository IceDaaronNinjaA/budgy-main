import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { requestPasswordReset } from '../services/AuthService';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

export function PasswordResetModal({ visible, initialEmail = '', onClose }) {
  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      {visible ? <PasswordResetForm initialEmail={initialEmail} onClose={onClose} /> : null}
    </Modal>
  );
}

function PasswordResetForm({ initialEmail, onClose }) {
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState('');
  const [isBusy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const close = () => {
    if (!isBusy) onClose();
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (resetError) {
      setError(resetError.message || 'Unable to send the reset email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.backdrop}>
      <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="subtitle" style={styles.title}>Reset your password</ThemedText>
          {sent ? (
            <>
              <ThemedText themeColor="textSecondary" style={styles.message}>
                If an account uses this email, we sent a password reset link. Check your inbox and spam folder.
              </ThemedText>
              <Pressable onPress={close} style={styles.primaryButton}>
                <ThemedText style={styles.primaryButtonText}>Done</ThemedText>
              </Pressable>
            </>
          ) : (
            <>
              <ThemedText themeColor="textSecondary" style={styles.message}>
                Enter your account email and we’ll send you a secure reset link.
              </ThemedText>
              <TextInput
                autoCapitalize="none"
                autoComplete="email"
                autoFocus
                keyboardType="email-address"
                onChangeText={(value) => { setEmail(value); setError(''); }}
                placeholder="Email"
                placeholderTextColor="#87909B"
                style={styles.input}
                value={email}
              />
              {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}
              <View style={styles.actions}>
                <Pressable disabled={isBusy} onPress={close} style={styles.cancelButton}>
                  <ThemedText themeColor="textSecondary">Cancel</ThemedText>
                </Pressable>
                <Pressable disabled={isBusy} onPress={submit} style={styles.primaryButton}>
                  {isBusy ? <ActivityIndicator color="#111827" /> : <ThemedText style={styles.primaryButtonText}>Send link</ThemedText>}
                </Pressable>
              </View>
            </>
          )}
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, padding: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(17, 24, 39, 0.55)' },
  card: { width: '100%', maxWidth: 420, padding: 24, borderRadius: 22 },
  title: { marginBottom: 8 },
  message: { marginBottom: 18, lineHeight: 20 },
  input: { minHeight: 48, marginBottom: 10, paddingHorizontal: 14, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 12, color: '#111827', backgroundColor: '#F9FAFB' },
  error: { marginBottom: 10, color: '#B91C1C' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12 },
  cancelButton: { minHeight: 48, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  primaryButton: { minHeight: 48, paddingHorizontal: 20, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC400' },
  primaryButtonText: { color: '#111827', fontWeight: '700' },
});
