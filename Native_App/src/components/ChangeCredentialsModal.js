import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView
} from 'react-native';
import { Haptics } from '../utils/haptics';
import { X, KeyRound, Grid, Eye, EyeOff, ShieldCheck } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { authAPI, setToken } from '../services/api';
import { useKeyboard } from '../hooks/useKeyboard';

export const ChangeCredentialsModal = ({
  visible,
  type = 'password', // 'password' | 'pin'
  onClose
}) => {
  const { colors, session, setSession, showToast } = useApp();
  const { keyboardHeight, isKeyboardVisible } = useKeyboard();
  const isPin = type === 'pin';

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleReset = () => {
    setCurrentPw('');
    setNewPw('');
    setConfirmNewPw('');
    setShowCurrent(false);
    setShowNew(false);
    setError('');
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  const handleSubmit = async () => {
    setError('');

    if (!currentPw.trim()) {
      setError(`Please enter your current ${isPin ? 'PIN or password' : 'password'}.`);
      return;
    }

    if (isPin) {
      const cleanPin = newPw.trim();
      if (!/^\d{4}$/.test(cleanPin)) {
        setError('New PIN must be exactly 4 digits.');
        return;
      }
      if (cleanPin !== confirmNewPw.trim()) {
        setError('PINs do not match.');
        return;
      }
    } else {
      if (newPw.length < 8) {
        setError('New password must be at least 8 characters long.');
        return;
      }
      if (newPw !== confirmNewPw) {
        setError('New passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {}

      const res = await authAPI.changePassword({
        currentPassword: currentPw.trim(),
        newPassword: newPw.trim(),
        isPin
      });

      if (res?.token) {
        await setToken(res.token);
      }
      if (res?.user) {
        setSession(res.user);
      }

      showToast(res?.message || `${isPin ? 'PIN' : 'Password'} updated! All other sessions terminated.`);
      handleClose();
    } catch (err) {
      setError(err.message || `Failed to update ${isPin ? 'PIN' : 'password'}. Please check your current credentials.`);
    } finally {
      setLoading(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.overlay,
          Platform.OS === 'android' && isKeyboardVisible && keyboardHeight > 0 && {
            justifyContent: 'flex-end',
            paddingBottom: keyboardHeight + 16,
          }
        ]}
      >
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={handleClose}
        />

        <View style={[styles.dialog, { backgroundColor: colors.panel, borderColor: colors.line }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.line }]}>
            <View style={styles.headerTitleRow}>
              <View style={[styles.iconCircle, { backgroundColor: colors.soft }]}>
                {isPin ? (
                  <Grid size={18} color={colors.accent} />
                ) : (
                  <KeyRound size={18} color={colors.accent} />
                )}
              </View>
              <Text style={[styles.title, { color: colors.ink }]}>
                {isPin
                  ? (session?.hasPin || session?.authType === 'pin' ? 'Change 4-Digit PIN' : 'Set 4-Digit PIN')
                  : 'Change Password'}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeBtn}
              onPress={handleClose}
              disabled={loading}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={18} color={colors.muted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
            {error ? (
              <View style={[styles.errorBox, { backgroundColor: 'rgba(239, 68, 68, 0.12)', borderColor: '#EF4444' }]}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* Current Credential */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.muted }]}>
                CURRENT {isPin ? 'PIN OR PASSWORD' : 'PASSWORD'} *
              </Text>
              <View style={[styles.inputWrap, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                <TextInput
                  style={[styles.input, { color: colors.ink }]}
                  placeholder={isPin ? 'Current PIN or password' : 'Enter current password'}
                  placeholderTextColor={colors.muted}
                  secureTextEntry={!showCurrent}
                  value={currentPw}
                  onChangeText={setCurrentPw}
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={styles.eyeBtn}
                  onPress={() => setShowCurrent(!showCurrent)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  {showCurrent ? <EyeOff size={16} color={colors.muted} /> : <Eye size={16} color={colors.muted} />}
                </TouchableOpacity>
              </View>
            </View>

            {/* New Credential */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.muted }]}>
                NEW {isPin ? '4-DIGIT PIN' : 'PASSWORD'} *
              </Text>
              <View style={[styles.inputWrap, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                <TextInput
                  style={[styles.input, { color: colors.ink }]}
                  placeholder={isPin ? '4 digits (e.g. 1234)' : 'At least 8 characters'}
                  placeholderTextColor={colors.muted}
                  secureTextEntry={!showNew}
                  value={newPw}
                  onChangeText={setNewPw}
                  keyboardType={isPin ? 'number-pad' : 'default'}
                  maxLength={isPin ? 4 : undefined}
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={styles.eyeBtn}
                  onPress={() => setShowNew(!showNew)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  {showNew ? <EyeOff size={16} color={colors.muted} /> : <Eye size={16} color={colors.muted} />}
                </TouchableOpacity>
              </View>
            </View>

            {/* Confirm Credential */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.muted }]}>
                CONFIRM NEW {isPin ? 'PIN' : 'PASSWORD'} *
              </Text>
              <View style={[styles.inputWrap, { backgroundColor: colors.soft, borderColor: colors.line }]}>
                <TextInput
                  style={[styles.input, { color: colors.ink }]}
                  placeholder={isPin ? 'Re-enter 4 digits' : 'Re-enter new password'}
                  placeholderTextColor={colors.muted}
                  secureTextEntry={!showNew}
                  value={confirmNewPw}
                  onChangeText={setConfirmNewPw}
                  keyboardType={isPin ? 'number-pad' : 'default'}
                  maxLength={isPin ? 4 : undefined}
                  autoCapitalize="none"
                />
              </View>
            </View>

            <View style={styles.tipBox}>
              <ShieldCheck size={14} color={colors.muted} />
              <Text style={[styles.tipText, { color: colors.muted }]}>
                Updating credentials terminates all other signed-in devices immediately for security.
              </Text>
            </View>
          </ScrollView>

          {/* Actions */}
          <View style={[styles.footer, { borderTopColor: colors.line }]}>
            <TouchableOpacity
              style={[styles.cancelBtn, { borderColor: colors.line }]}
              onPress={handleClose}
              disabled={loading}
            >
              <Text style={[styles.cancelText, { color: colors.muted }]}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: colors.accent }]}
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.accentInk} />
              ) : (
                <Text style={[styles.submitText, { color: colors.accentInk }]}>
                  {isPin ? 'Save PIN' : 'Update Password'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: {
    fontSize: 16,
    fontWeight: '700'
  },
  closeBtn: {
    padding: 4
  },
  body: {
    padding: 18,
    maxHeight: 380
  },
  errorBox: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12.5,
    lineHeight: 18
  },
  fieldGroup: {
    marginBottom: 14
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 6
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 10
  },
  eyeBtn: {
    padding: 6
  },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
    marginBottom: 4
  },
  tipText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '600'
  },
  submitBtn: {
    paddingHorizontal: 20,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 110
  },
  submitText: {
    fontSize: 13,
    fontWeight: '700'
  }
});
