import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { Haptics } from '../utils/haptics';
import { X, Mail, CheckCircle2, RotateCcw } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { authAPI } from '../services/api';
import { useKeyboard } from '../hooks/useKeyboard';

export const RecoveryEmailModal = ({ visible, onClose }) => {
  const { colors, session, setSession, showToast } = useApp();
  const { keyboardHeight, isKeyboardVisible } = useKeyboard();

  const [step, setStep] = useState('input'); // 'input' | 'otp'
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  useEffect(() => {
    if (visible) {
      setStep('input');
      setEmail(session?.email || '');
      setOtp('');
      setError('');
      setResendTimer(0);
    }
  }, [visible, session?.email]);

  useEffect(() => {
    if (resendTimer > 0) {
      const timer = setTimeout(() => setResendTimer(prev => prev - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendTimer]);

  const handleSendOtp = async () => {
    setError('');
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (cleanEmail === (session?.email || '').toLowerCase()) {
      setError('This is already your registered email address.');
      return;
    }

    setLoading(true);
    try {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {}
      const res = await authAPI.requestEmailOtp(cleanEmail);
      setStep('otp');
      setResendTimer(60);
      showToast(res?.message || `Verification code sent to ${cleanEmail}`);
    } catch (err) {
      setError(err.message || 'Could not send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setLoading(true);
    try {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {}
      const res = await authAPI.verifyEmailOtp(cleanEmail, cleanOtp);
      if (res?.user) {
        setSession(res.user);
      }
      showToast('Email verified and updated successfully!');
      onClose();
    } catch (err) {
      setError(err.message || 'Invalid or expired verification code.');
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
      onRequestClose={onClose}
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
          onPress={onClose}
        />

        <View style={[styles.dialog, { backgroundColor: colors.panel, borderColor: colors.line }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.line }]}>
            <View style={styles.headerTitleRow}>
              <View style={[styles.iconCircle, { backgroundColor: colors.soft }]}>
                <Mail size={18} color={colors.accent} />
              </View>
              <Text style={[styles.title, { color: colors.ink }]}>
                {step === 'input' ? 'Recovery Email' : 'Verify Email Code'}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              disabled={loading}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={18} color={colors.muted} />
            </TouchableOpacity>
          </View>

          <View style={styles.body}>
            {error ? (
              <View style={[styles.errorBox, { backgroundColor: 'rgba(239, 68, 68, 0.12)', borderColor: '#EF4444' }]}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {step === 'input' ? (
              <>
                <Text style={[styles.label, { color: colors.muted }]}>
                  NEW RECOVERY EMAIL ADDRESS *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.soft,
                      borderColor: colors.line,
                      color: colors.ink
                    }
                  ]}
                  placeholder="name@company.com"
                  placeholderTextColor={colors.muted}
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoFocus
                />
                <Text style={[styles.hint, { color: colors.muted }]}>
                  We will send a 6-digit one-time password to verify ownership before updating.
                </Text>
              </>
            ) : (
              <>
                <Text style={[styles.label, { color: colors.muted }]}>
                  ENTER 6-DIGIT CODE SENT TO {email.toUpperCase()} *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    styles.otpInput,
                    {
                      backgroundColor: colors.soft,
                      borderColor: colors.line,
                      color: colors.ink
                    }
                  ]}
                  placeholder="000000"
                  placeholderTextColor={colors.muted}
                  value={otp}
                  onChangeText={setOtp}
                  keyboardType="number-pad"
                  maxLength={6}
                  autoFocus
                />

                <View style={styles.resendRow}>
                  {resendTimer > 0 ? (
                    <Text style={[styles.resendTimerText, { color: colors.muted }]}>
                      Resend code in {resendTimer}s
                    </Text>
                  ) : (
                    <TouchableOpacity onPress={handleSendOtp} disabled={loading}>
                      <Text style={[styles.resendBtnText, { color: colors.accent }]}>
                        Resend verification code
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity onPress={() => setStep('input')} disabled={loading}>
                    <Text style={[styles.changeEmailText, { color: colors.muted }]}>
                      Change email
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>

          {/* Footer */}
          <View style={[styles.footer, { borderTopColor: colors.line }]}>
            <TouchableOpacity
              style={[styles.cancelBtn, { borderColor: colors.line }]}
              onPress={onClose}
              disabled={loading}
            >
              <Text style={[styles.cancelText, { color: colors.muted }]}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: colors.accent }]}
              onPress={step === 'input' ? handleSendOtp : handleVerifyOtp}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.accentInk} />
              ) : (
                <Text style={[styles.submitText, { color: colors.accentInk }]}>
                  {step === 'input' ? 'Send Code' : 'Verify & Save'}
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
    padding: 18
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
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 8
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14
  },
  otpInput: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 6,
    textAlign: 'center'
  },
  hint: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12
  },
  resendTimerText: {
    fontSize: 12
  },
  resendBtnText: {
    fontSize: 12,
    fontWeight: '700'
  },
  changeEmailText: {
    fontSize: 12,
    textDecorationLine: 'underline'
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
