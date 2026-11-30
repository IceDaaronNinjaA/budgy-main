import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { signOut } from 'firebase/auth';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { auth } from '../../config/firebase';
import { useThemeContext } from '../context/ThemeContext';
import {
  deleteProfilePicture,
  getUserProfile,
  saveUserProfile,
  uploadProfilePicture,
} from '../services/UserService';

function SettingRow({ icon, title, subtitle, value, onPress, disabled = false, rightElement }) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.settingRow,
        pressed && onPress && styles.pressed,
      ]}
      onPress={onPress}
      disabled={!onPress || disabled}
    >
      <View style={styles.iconBox}>
        <ThemedText style={styles.icon}>{icon}</ThemedText>
      </View>

      <View style={styles.rowContent}>
        <ThemedText type="smallBold">{title}</ThemedText>
        {subtitle ? (
          <ThemedText type="small" themeColor="textSecondary">
            {subtitle}
          </ThemedText>
        ) : null}
      </View>

      {rightElement ? (
        rightElement
      ) : (
        <>
          {value ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.valueText}>
              {value}
            </ThemedText>
          ) : null}

          {onPress ? (
            <ThemedText themeColor="textSecondary" style={styles.arrow}>
              ›
            </ThemedText>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const currentUser = auth.currentUser;
  const { colorScheme, setThemeMode } = useThemeContext();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [profile, setProfile] = useState(null);

  // Unified Edit Profile Modal state
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhotoUri, setEditPhotoUri] = useState(null);
  const [isPhotoRemoved, setIsPhotoRemoved] = useState(false);

  // Fetch profile on mount
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      if (!currentUser?.uid) return;
      setIsLoading(true);
      try {
        const userProfile = await getUserProfile(currentUser.uid);
        if (isMounted) {
          setProfile(userProfile);
          setEditName(userProfile.displayName || '');
          if (userProfile?.themeMode) {
            setThemeMode(userProfile.themeMode);
          }
        }
      } catch (error) {
        Alert.alert('Error', 'Failed to load user profile: ' + error.message);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadData();
    return () => {
      isMounted = false;
    };
  }, [currentUser?.uid, setThemeMode]);

  // Open Edit Profile Modal
  const openEditModal = () => {
    setEditName(profile?.displayName || '');
    setEditPhotoUri(null);
    setIsPhotoRemoved(false);
    setShowEditProfileModal(true);
  };

  // Handle Pick Image inside Edit Modal
  const handlePickModalPhoto = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        Alert.alert('Permission Required', 'Permission to access media library is required to select a profile picture.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setEditPhotoUri(result.assets[0].uri);
        setIsPhotoRemoved(false);
      }
    } catch (err) {
      Alert.alert('Photo Error', 'Failed to pick image: ' + err.message);
    }
  };

  // Handle Remove Photo inside Edit Modal
  const handleRemoveModalPhoto = () => {
    setEditPhotoUri(null);
    setIsPhotoRemoved(true);
  };

  // Unified Save Profile Function (saves both Name and Profile Picture together)
  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      Alert.alert('Invalid Name', 'Please enter a valid display name.');
      return;
    }

    setIsSaving(true);
    try {
      let finalPhotoURL = profile?.photoURL;

      // 1. If user chose to remove photo
      if (isPhotoRemoved) {
        await deleteProfilePicture(currentUser.uid);
        finalPhotoURL = null;
      }
      // 2. If user picked a new local image
      else if (editPhotoUri) {
        finalPhotoURL = await uploadProfilePicture(currentUser.uid, editPhotoUri);
      }

      // 3. Save name and updated profile fields in Firestore & Auth
      const updated = await saveUserProfile(currentUser.uid, {
        displayName: editName.trim(),
        photoURL: finalPhotoURL,
      });

      setProfile(updated);
      setShowEditProfileModal(false);
      Alert.alert('Success', 'Profile changes saved successfully!');
    } catch (err) {
      Alert.alert('Save Error', 'Failed to save profile changes: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Dark Mode Toggle
  const handleToggleDarkMode = async (isDark) => {
    const newMode = isDark ? 'dark' : 'light';
    await setThemeMode(newMode);
    if (currentUser?.uid) {
      saveUserProfile(currentUser.uid, { themeMode: newMode }).catch(() => {});
    }
  };

  // Save Notification Switch Preference
  const handleTogglePreference = async (key) => {
    if (!profile) return;
    const currentPrefs = profile.preferences || {};
    const updatedPrefs = {
      ...currentPrefs,
      [key]: !currentPrefs[key],
    };

    setProfile((prev) => ({ ...prev, preferences: updatedPrefs }));
    try {
      await saveUserProfile(currentUser.uid, { preferences: updatedPrefs });
    } catch (err) {
      setProfile((prev) => ({ ...prev, preferences: currentPrefs }));
      Alert.alert('Error', 'Failed to update preference: ' + err.message);
    }
  };

  // Logout Flow
  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to log out of Budgy?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            try {
              await signOut(auth);
            } catch (err) {
              Alert.alert('Logout Error', err.message);
            }
          },
        },
      ]
    );
  };

  const getInitials = () => {
    const name = profile?.displayName || currentUser?.email || 'B';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const displayAvatarUri = isPhotoRemoved
    ? null
    : editPhotoUri || profile?.photoURL;

  if (isLoading) {
    return (
      <ThemedView style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#FFC531" />
        <ThemedText style={styles.loadingText}>Loading settings...</ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Header Title */}
          <ThemedText type="subtitle" style={styles.heading}>
            Profile & Settings
          </ThemedText>

          <ThemedText themeColor="textSecondary" style={styles.subheading}>
            Manage your account details and app preferences.
          </ThemedText>

          {/* Profile Dark Navy Card */}
          <View style={styles.profileCard}>
            <Pressable onPress={openEditModal} style={styles.avatarWrapper}>
              {profile?.photoURL ? (
                <Image source={{ uri: profile.photoURL }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarCircle}>
                  <ThemedText style={styles.avatarInitials}>{getInitials()}</ThemedText>
                </View>
              )}
              <View style={styles.cameraOverlay}>
                <ThemedText style={styles.cameraIcon}>📷</ThemedText>
              </View>
            </Pressable>

            <View style={styles.profileInfo}>
              <View style={styles.nameRow}>
                <ThemedText style={styles.profileName} numberOfLines={1}>
                  {profile?.displayName || 'Budgy User'}
                </ThemedText>
                <Pressable onPress={openEditModal} style={styles.editIconBtn}>
                  <ThemedText style={styles.editText}>✏️</ThemedText>
                </Pressable>
              </View>

              <ThemedText style={styles.profileEmail} numberOfLines={1}>
                {profile?.email || currentUser?.email || 'No email registered'}
              </ThemedText>

              <View style={styles.badge}>
                <ThemedText style={styles.badgeText}>Budgy Member</ThemedText>
              </View>
            </View>
          </View>

          {/* Section: Account & Profile */}
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
            ACCOUNT & PROFILE
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.card}>
            <SettingRow
              icon="👤"
              title="Edit Profile"
              subtitle="Change your name and profile picture"
              value={profile?.displayName}
              onPress={openEditModal}
            />
          </ThemedView>

          {/* Section: Appearance */}
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
            APPEARANCE
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.card}>
            <SettingRow
              icon="🌙"
              title="Dark Mode"
              subtitle="Switch between light and dark theme"
              rightElement={
                <Switch
                  value={colorScheme === 'dark'}
                  onValueChange={handleToggleDarkMode}
                  trackColor={{ false: '#D1D5DB', true: '#22C55E' }}
                  thumbColor="#FFFFFF"
                />
              }
            />
          </ThemedView>

          {/* Section: Notifications */}
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
            NOTIFICATIONS
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.card}>
            <SettingRow
              icon="⚠️"
              title="Budget Overspend Alerts"
              subtitle="Notify when budget limit is exceeded"
              rightElement={
                <Switch
                  value={Boolean(profile?.preferences?.budgetAlerts)}
                  onValueChange={() => handleTogglePreference('budgetAlerts')}
                  trackColor={{ false: '#D1D5DB', true: '#22C55E' }}
                  thumbColor="#FFFFFF"
                />
              }
            />

            <View style={styles.divider} />

            <SettingRow
              icon="📅"
              title="Bill Due Reminders"
              subtitle="Remind before scheduled bills"
              rightElement={
                <Switch
                  value={Boolean(profile?.preferences?.billReminders)}
                  onValueChange={() => handleTogglePreference('billReminders')}
                  trackColor={{ false: '#D1D5DB', true: '#22C55E' }}
                  thumbColor="#FFFFFF"
                />
              }
            />

            <View style={styles.divider} />

            <SettingRow
              icon="📊"
              title="Weekly Financial Summary"
              subtitle="Receive weekly spending insights"
              rightElement={
                <Switch
                  value={Boolean(profile?.preferences?.weeklySummary)}
                  onValueChange={() => handleTogglePreference('weeklySummary')}
                  trackColor={{ false: '#D1D5DB', true: '#22C55E' }}
                  thumbColor="#FFFFFF"
                />
              }
            />
          </ThemedView>

          {/* Section: Budget Management */}
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
            BUDGET MANAGEMENT
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.card}>
            <SettingRow
              icon="💰"
              title="Budgets"
              subtitle="Manage your active budgets"
              onPress={() => router.push('/budgets')}
            />

            <View style={styles.divider} />

            <SettingRow
              icon="🔄"
              title="Recurring Rules"
              subtitle="Manage recurring rules"
              onPress={() =>
                Alert.alert(
                  'Recurring Rules',
                  'Recurring rules are automatically processed based on your scheduled transactions.'
                )
              }
            />
          </ThemedView>

          {/* Section: Security / Logout */}
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
            SECURITY
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.card}>
            <Pressable
              style={({ pressed }) => [styles.logoutRow, pressed && styles.pressed]}
              onPress={handleLogout}
            >
              <View style={[styles.iconBox, styles.logoutIconBox]}>
                <ThemedText style={styles.logoutIcon}>🚪</ThemedText>
              </View>
              <View style={styles.rowContent}>
                <ThemedText type="smallBold" style={styles.logoutText}>
                  Log Out
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Sign out of your Budgy account
                </ThemedText>
              </View>
            </Pressable>
          </ThemedView>

          {/* Footer */}
          <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
            Budgy v1.0.0 • Your money, made clearer
          </ThemedText>
        </ScrollView>
      </SafeAreaView>

      {/* Unified Edit Profile Modal */}
      <Modal visible={showEditProfileModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ThemedView type="backgroundElement" style={styles.modalContent}>
            <ThemedText type="subtitle" style={styles.modalTitle}>
              Edit Profile
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.modalSubtitle}>
              Update your photo and display name together.
            </ThemedText>

            {/* Photo Preview & Buttons */}
            <View style={styles.modalAvatarContainer}>
              <Pressable onPress={handlePickModalPhoto}>
                {displayAvatarUri ? (
                  <Image source={{ uri: displayAvatarUri }} style={styles.modalAvatarImage} />
                ) : (
                  <View style={styles.modalAvatarCircle}>
                    <ThemedText style={styles.modalAvatarInitials}>{getInitials()}</ThemedText>
                  </View>
                )}
              </Pressable>

              <View style={styles.photoActionsRow}>
                <Pressable style={styles.photoActionBtn} onPress={handlePickModalPhoto}>
                  <ThemedText style={styles.photoActionBtnText}>📷 Change Photo</ThemedText>
                </Pressable>
                {displayAvatarUri ? (
                  <Pressable style={styles.photoRemoveBtn} onPress={handleRemoveModalPhoto}>
                    <ThemedText style={styles.photoRemoveBtnText}>🗑️ Remove</ThemedText>
                  </Pressable>
                ) : null}
              </View>
            </View>

            {/* Name Input */}
            <ThemedText type="smallBold" style={styles.inputLabel}>
              Display Name
            </ThemedText>
            <TextInput
              style={styles.textInput}
              value={editName}
              onChangeText={setEditName}
              placeholder="Enter your name"
              placeholderTextColor="#9CA3AF"
            />

            {/* Actions */}
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalButton, styles.cancelBtn]}
                onPress={() => setShowEditProfileModal(false)}
                disabled={isSaving}
              >
                <ThemedText style={styles.cancelBtnText}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalButton, styles.saveBtn]}
                onPress={handleSaveProfile}
                disabled={isSaving}
              >
                {isSaving ? (
                  <ActivityIndicator color="#1F2A33" />
                ) : (
                  <ThemedText style={styles.saveBtnText}>Save Profile</ThemedText>
                )}
              </Pressable>
            </View>
          </ThemedView>
        </View>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 16,
    fontWeight: '600',
  },
  safeArea: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 110,
  },
  heading: {
    fontSize: 26,
    fontWeight: '700',
    marginBottom: 4,
  },
  subheading: {
    fontSize: 14,
    marginBottom: 16,
  },

  /* Dark Navy Profile Card */
  profileCard: {
    backgroundColor: '#1F2A33',
    borderRadius: 22,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarImage: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: '#FFC531',
  },
  avatarCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#2A3844',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFC531',
  },
  avatarInitials: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFC531',
  },
  cameraOverlay: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#FFC531',
    borderRadius: 12,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraIcon: {
    fontSize: 12,
  },
  profileInfo: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    flexShrink: 1,
  },
  editIconBtn: {
    padding: 2,
  },
  editText: {
    fontSize: 14,
  },
  profileEmail: {
    fontSize: 13,
    color: '#9CA3AF',
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFC531',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    marginTop: 4,
  },
  badgeText: {
    color: '#1F2A33',
    fontSize: 11,
    fontWeight: '700',
  },

  /* Sections */
  sectionTitle: {
    fontSize: 12,
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 12,
  },
  card: {
    borderRadius: 18,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    gap: 14,
    paddingVertical: 12,
  },
  pressed: {
    opacity: 0.65,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(128,128,128,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 18,
  },
  rowContent: {
    flex: 1,
    gap: 2,
  },
  valueText: {
    maxWidth: 120,
    textAlign: 'right',
  },
  arrow: {
    fontSize: 22,
    marginLeft: 4,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(128,128,128,0.2)',
  },

  /* Logout */
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    gap: 14,
    paddingVertical: 12,
  },
  logoutIconBox: {
    backgroundColor: '#FEE2E2',
  },
  logoutIcon: {
    fontSize: 18,
  },
  logoutText: {
    color: '#DC2626',
    fontWeight: '700',
  },
  footer: {
    textAlign: 'center',
    marginTop: 20,
    marginBottom: 10,
  },

  /* Modals */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    borderRadius: 20,
    padding: 20,
    maxHeight: '85%',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 4,
  },
  modalSubtitle: {
    marginBottom: 16,
  },
  modalAvatarContainer: {
    alignItems: 'center',
    marginVertical: 14,
    gap: 12,
  },
  modalAvatarImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: '#FFC531',
  },
  modalAvatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#2A3844',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#FFC531',
  },
  modalAvatarInitials: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFC531',
  },
  photoActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  photoActionBtn: {
    backgroundColor: 'rgba(255, 197, 49, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  photoActionBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1F2A33',
  },
  photoRemoveBtn: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  photoRemoveBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#DC2626',
  },
  inputLabel: {
    marginBottom: 6,
    marginTop: 4,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#111827',
    backgroundColor: '#FFFFFF',
    marginBottom: 20,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  modalButton: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    minWidth: 100,
    alignItems: 'center',
  },
  cancelBtn: {
    backgroundColor: '#E5E7EB',
  },
  cancelBtnText: {
    color: '#374151',
    fontWeight: '600',
  },
  saveBtn: {
    backgroundColor: '#FFC531',
  },
  saveBtnText: {
    color: '#1F2A33',
    fontWeight: '700',
  },
});
