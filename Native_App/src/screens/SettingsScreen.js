import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Haptics } from '../utils/haptics';
import {
  Sun,
  Moon,
  Smartphone,
  Check,
  Shield,
  KeyRound,
  Grid,
  Laptop,
  ShieldCheck,
  LogOut,
  Camera,
  Mail,
  ChevronRight,
  Bell
} from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { AppHeader } from '../components/AppHeader';
import { Avatar } from '../components/Avatar';
import { ACCENTS } from '../theme/colors';
import { authAPI } from '../services/api';
import { openBatteryOptimizationSettings } from '../services/notificationService';
import { ChangeCredentialsModal } from '../components/ChangeCredentialsModal';
import { ActiveSessionsModal } from '../components/ActiveSessionsModal';
import { RecoveryEmailModal } from '../components/RecoveryEmailModal';
import { PrivacyPolicyModal } from '../components/PrivacyPolicyModal';
import { AdminPanelModal } from '../components/AdminPanelModal';

export const SettingsScreen = () => {
  const {
    colors,
    session,
    themeMode,
    changeTheme,
    accentKey,
    changeAccent,
    signOut,
    updateProfilePhoto,
    removeProfilePhoto,
    showToast
  } = useApp();

  const [activeSessionsCount, setActiveSessionsCount] = useState(1);
  const [photoUploading, setPhotoUploading] = useState(false);

  // Modal States
  const [credentialModal, setCredentialModal] = useState({ open: false, type: 'password' });
  const [sessionsModalOpen, setSessionsModalOpen] = useState(false);
  const [recoveryEmailModalOpen, setRecoveryEmailModalOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  // Load active session count
  useEffect(() => {
    authAPI.getSessions().then(res => {
      if (res?.sessions && Array.isArray(res.sessions)) {
        setActiveSessionsCount(res.sessions.length);
      }
    }).catch(() => {});
  }, [sessionsModalOpen]);

  // Handle Photo Picker (Gallery)
  const handleChangePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Please enable photo gallery access to upload a profile picture.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const base64Data = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;

        setPhotoUploading(true);
        try {
          try {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          } catch {}
          await updateProfilePhoto(base64Data);
          showToast('Profile photo updated!');
        } catch (err) {
          showToast(err.message || 'Failed to update photo.');
        } finally {
          setPhotoUploading(false);
        }
      }
    } catch {
      showToast('Could not open image picker.');
    }
  };

  // Handle Remove Photo
  const handleRemovePhoto = () => {
    Alert.alert(
      'Remove Photo',
      'Are you sure you want to remove your profile photo?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setPhotoUploading(true);
            try {
              await removeProfilePhoto();
              showToast('Profile photo removed.');
            } catch {
              showToast('Failed to remove photo.');
            } finally {
              setPhotoUploading(false);
            }
          }
        }
      ]
    );
  };


  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out of MyDeepWork?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => {
            try {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            } catch {}
            signOut();
          }
        }
      ]
    );
  };

  const themeOptions = [
    { key: 'auto', label: 'System', icon: Smartphone },
    { key: 'light', label: 'Light', icon: Sun },
    { key: 'dark', label: 'Dark', icon: Moon }
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <AppHeader
        title="Settings & Profile"
        subtitle="Account, Appearance & Security"
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* User Profile Card matching screenshot 1 */}
        <View style={[styles.profileCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
          <View style={styles.profileTopRow}>
            {/* Avatar with Camera Overlay */}
            <View style={styles.avatarWrap}>
              <Avatar
                photo={session?.photo}
                name={session?.name || 'User'}
                size={62}
                backgroundColor={colors.accent}
                textColor={colors.accentInk}
              />
              <TouchableOpacity
                style={[styles.cameraBadge, { backgroundColor: colors.panel, borderColor: colors.line }]}
                onPress={handleChangePhoto}
                disabled={photoUploading}
                activeOpacity={0.8}
              >
                {photoUploading ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Camera size={14} color={colors.ink} />
                )}
              </TouchableOpacity>
            </View>

            {/* Name, Handle & Online Badge */}
            <View style={styles.profileDetails}>
              <Text style={[styles.profileName, { color: colors.ink }]}>
                {session?.name || 'Sharad'}
              </Text>
              <View style={styles.handleRow}>
                <Text style={[styles.profileHandle, { color: colors.muted }]}>
                  @{session?.username || 'user'}
                </Text>
                <View style={[styles.onlinePill, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                  <View style={[styles.onlineDot, { backgroundColor: '#10B981' }]} />
                  <Text style={[styles.onlineText, { color: '#10B981' }]}>Online</Text>
                </View>
              </View>

              {/* Photo Actions */}
              <View style={styles.photoActionsRow}>
                <TouchableOpacity onPress={handleChangePhoto} disabled={photoUploading}>
                  <Text style={[styles.photoActionLink, { color: colors.accent }]}>Change photo</Text>
                </TouchableOpacity>

                {Boolean(session?.photo) && (
                  <TouchableOpacity onPress={handleRemovePhoto} disabled={photoUploading}>
                    <Text style={[styles.photoActionLink, { color: colors.muted }]}>Remove</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>

          {/* Recovery Email Box */}
          <View style={[styles.recoveryEmailBox, { backgroundColor: colors.soft }]}>
            <View style={styles.recoveryEmailHeader}>
              <View style={styles.recoveryTitleRow}>
                <Mail size={13} color={colors.muted} />
                <Text style={[styles.recoveryTitle, { color: colors.muted }]}>RECOVERY EMAIL</Text>
              </View>
              <TouchableOpacity onPress={() => setRecoveryEmailModalOpen(true)}>
                <Text style={[styles.recoveryChangeBtn, { color: colors.accent }]}>Change</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.recoveryEmailValue, { color: colors.ink }]} numberOfLines={1}>
              {session?.email || 'No recovery email set'}
            </Text>
          </View>
        </View>

        {/* Theme Colour Palettes matching screenshot 1 */}
        <View style={[styles.sectionCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionHeading, { color: colors.muted }]}>THEME COLOUR</Text>
            <Text style={[styles.activeAccentName, { color: colors.accent }]}>
              {colors.accentName}
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.colorPaletteRow}
          >
            {Object.entries(ACCENTS).map(([key, item]) => {
              const isSelected = accentKey === key;
              const swatchColor = colors.isDark ? item.d : item.l;
              return (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.colorCircle,
                    { backgroundColor: swatchColor },
                    isSelected && [styles.colorCircleActive, { borderColor: swatchColor }]
                  ]}
                  onPress={() => {
                    try {
                      Haptics.selectionAsync();
                    } catch {}
                    changeAccent(key);
                  }}
                  activeOpacity={0.8}
                >
                  {isSelected && (
                    <Check size={16} color={item.lInk} strokeWidth={3} />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Appearance Segmented Control matching screenshot 1 */}
        <View style={[styles.sectionCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
          <Text style={[styles.sectionHeading, { color: colors.muted, marginBottom: 10 }]}>APPEARANCE</Text>
          <View style={[styles.appearanceSegment, { backgroundColor: colors.soft }]}>
            {themeOptions.map(opt => {
              const isSelected = themeMode === opt.key;
              const IconComp = opt.icon;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[
                    styles.appearanceBtn,
                    isSelected && [styles.appearanceBtnActive, { backgroundColor: colors.panel }]
                  ]}
                  onPress={() => {
                    try {
                      Haptics.selectionAsync();
                    } catch {}
                    changeTheme(opt.key);
                  }}
                  activeOpacity={0.8}
                >
                  <IconComp
                    size={17}
                    color={isSelected ? colors.accent : colors.muted}
                  />
                  <Text
                    style={[
                      styles.appearanceBtnText,
                      { color: isSelected ? colors.ink : colors.muted },
                      isSelected && { fontWeight: '700' }
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Navigation Menu Items matching screenshot 1 */}
        <View style={[styles.menuCard, { backgroundColor: colors.panel, borderColor: colors.line }]}>
          {/* Admin · People (Only if admin) */}
          {session?.role === 'admin' && (
            <TouchableOpacity
              style={[styles.menuItem, { borderBottomColor: colors.line }]}
              onPress={() => setAdminModalOpen(true)}
              activeOpacity={0.7}
            >
              <View style={styles.menuItemLeft}>
                <View style={[styles.menuIconCircle, { backgroundColor: colors.soft }]}>
                  <Shield size={16} color={colors.accent} />
                </View>
                <Text style={[styles.menuItemText, { color: colors.ink }]}>Admin · People</Text>
              </View>
              <ChevronRight size={18} color={colors.muted} />
            </TouchableOpacity>
          )}

          {/* Change Password */}
          <TouchableOpacity
            style={[styles.menuItem, { borderBottomColor: colors.line }]}
            onPress={() => setCredentialModal({ open: true, type: 'password' })}
            activeOpacity={0.7}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: colors.soft }]}>
                <KeyRound size={16} color={colors.ink} />
              </View>
              <Text style={[styles.menuItemText, { color: colors.ink }]}>Change Password</Text>
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </TouchableOpacity>

          {/* Change 4-Digit PIN */}
          <TouchableOpacity
            style={[styles.menuItem, { borderBottomColor: colors.line }]}
            onPress={() => setCredentialModal({ open: true, type: 'pin' })}
            activeOpacity={0.7}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: colors.soft }]}>
                <Grid size={16} color={colors.ink} />
              </View>
              <Text style={[styles.menuItemText, { color: colors.ink }]}>
                {session?.hasPin || session?.authType === 'pin' ? 'Change 4-Digit PIN' : 'Add 4-Digit PIN'}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </TouchableOpacity>

          {/* Active Devices & Sessions */}
          <TouchableOpacity
            style={[styles.menuItem, { borderBottomColor: colors.line }]}
            onPress={() => setSessionsModalOpen(true)}
            activeOpacity={0.7}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: colors.soft }]}>
                <Laptop size={16} color={colors.ink} />
              </View>
              <Text style={[styles.menuItemText, { color: colors.ink }]}>Active Devices & Sessions</Text>
            </View>

            <View style={styles.menuItemRight}>
              <View style={[styles.sessionsBadge, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                <Text style={[styles.sessionsBadgeText, { color: '#10B981' }]}>
                  {activeSessionsCount} active
                </Text>
              </View>
              <ChevronRight size={18} color={colors.muted} />
            </View>
          </TouchableOpacity>

          {/* Background Run & Alerts */}
          <TouchableOpacity
            style={[styles.menuItem, { borderBottomColor: colors.line }]}
            onPress={() => {
              Alert.alert(
                'Background Notifications',
                'To guarantee notifications arrive immediately when MyDeepWork is closed or cleared from memory, ensure your device battery optimization allows background activity.\n\nTap "Open Settings" to review app permissions.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Open Settings',
                    onPress: () => openBatteryOptimizationSettings()
                  }
                ]
              );
            }}
            activeOpacity={0.7}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
                <Bell size={16} color="#10B981" />
              </View>
              <Text style={[styles.menuItemText, { color: colors.ink }]}>Background Run & Alerts</Text>
            </View>
            <View style={styles.menuItemRight}>
              <View style={[styles.sessionsBadge, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                <Text style={[styles.sessionsBadgeText, { color: '#10B981' }]}>High Priority</Text>
              </View>
              <ChevronRight size={18} color={colors.muted} />
            </View>
          </TouchableOpacity>

          {/* Privacy Policy (DPDP) */}
          <TouchableOpacity
            style={[styles.menuItem, { borderBottomColor: colors.line }]}
            onPress={() => setPrivacyModalOpen(true)}
            activeOpacity={0.7}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: colors.soft }]}>
                <ShieldCheck size={16} color={colors.ink} />
              </View>
              <Text style={[styles.menuItemText, { color: colors.ink }]}>Privacy Policy (DPDP)</Text>
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </TouchableOpacity>

          {/* Sign Out */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={handleSignOut}
            activeOpacity={0.7}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}>
                <LogOut size={16} color="#EF4444" />
              </View>
              <Text style={[styles.menuItemText, { color: '#EF4444', fontWeight: '600' }]}>Sign out</Text>
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </TouchableOpacity>
        </View>

      </ScrollView>

      {/* Sub-Modals */}
      <ChangeCredentialsModal
        visible={credentialModal.open}
        type={credentialModal.type}
        onClose={() => setCredentialModal({ open: false, type: 'password' })}
      />

      <ActiveSessionsModal
        visible={sessionsModalOpen}
        onClose={() => setSessionsModalOpen(false)}
      />

      <RecoveryEmailModal
        visible={recoveryEmailModalOpen}
        onClose={() => setRecoveryEmailModalOpen(false)}
      />

      <PrivacyPolicyModal
        visible={privacyModalOpen}
        onClose={() => setPrivacyModalOpen(false)}
      />

      <AdminPanelModal
        visible={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 40
  },
  profileCard: {
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    gap: 14,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2
  },
  profileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16
  },
  avatarWrap: {
    position: 'relative'
  },
  cameraBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2
  },
  profileDetails: {
    flex: 1
  },
  profileName: {
    fontSize: 18,
    fontWeight: '700'
  },
  handleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2
  },
  profileHandle: {
    fontSize: 13
  },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3
  },
  onlineText: {
    fontSize: 10.5,
    fontWeight: '700'
  },
  photoActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 6
  },
  photoActionLink: {
    fontSize: 12.5,
    fontWeight: '600'
  },
  recoveryEmailBox: {
    padding: 12,
    borderRadius: 14,
    gap: 6
  },
  recoveryEmailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  recoveryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  recoveryTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6
  },
  recoveryChangeBtn: {
    fontSize: 12,
    fontWeight: '700'
  },
  recoveryEmailValue: {
    fontSize: 13,
    fontWeight: '600'
  },
  sectionCard: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    gap: 12
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6
  },
  activeAccentName: {
    fontSize: 12,
    fontWeight: '700'
  },
  colorPaletteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4
  },
  colorCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center'
  },
  colorCircleActive: {
    borderWidth: 3,
    borderColor: '#FFF'
  },
  appearanceSegment: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    gap: 4
  },
  appearanceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10
  },
  appearanceBtnActive: {
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1
  },
  appearanceBtnText: {
    fontSize: 13,
    fontWeight: '500'
  },
  menuCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden'
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  menuIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },
  menuItemText: {
    fontSize: 14,
    fontWeight: '500'
  },
  menuItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  sessionsBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10
  },
  sessionsBadgeText: {
    fontSize: 11,
    fontWeight: '700'
  }
});
