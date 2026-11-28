import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Haptics } from '../utils/haptics';
import { KeyRound, Users, ShieldCheck, ArrowRight, Eye, EyeOff } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { useKeyboard } from '../hooks/useKeyboard';

export const LoginScreen = () => {
  const { colors, pinLogin, teamLogin, showToast } = useApp();
  const { keyboardHeight, isKeyboardVisible } = useKeyboard();
  const scrollViewRef = useRef(null);

  const [mode, setMode] = useState('pin'); // 'pin' | 'team'
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleFocusInput = (yOffset = 140) => {
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({ y: yOffset, animated: true });
    }, 150);
  };

  const handleLogin = async () => {
    setError('');
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    if (mode === 'pin') {
      if (!name.trim()) {
        setError('Please enter your name');
        return;
      }
      if (!pin.trim()) {
        setError('Please enter your PIN');
        return;
      }
      setLoading(true);
      try {
        await pinLogin(name.trim(), pin.trim());
      } catch (err) {
        setError(err.message || 'Invalid name or PIN');
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } catch {}
      } finally {
        setLoading(false);
      }
    } else {
      if (!username.trim()) {
        setError('Please enter your username');
        return;
      }
      if (!password) {
        setError('Please enter your password');
        return;
      }
      setLoading(true);
      try {
        await teamLogin(username.trim(), password);
      } catch (err) {
        setError(err.message || 'Invalid username or password');
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } catch {}
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={[
            styles.scrollContent,
            keyboardHeight > 0 && { paddingBottom: (Platform.OS === 'android' ? keyboardHeight : 20) + 40 }
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.innerContainer, !isKeyboardVisible && styles.innerCentered]}>
            {/* Brand header */}
            <View style={styles.brandContainer}>
            <View style={[styles.logoIcon, { backgroundColor: colors.accent }]}>
              <ShieldCheck size={28} color={colors.accentInk} />
            </View>
            <Text style={[styles.brandTitle, { color: colors.ink }]}>
              Deep<Text style={{ color: colors.accent }}>Work</Text>
            </Text>
            <Text style={[styles.tagline, { color: colors.muted }]}>
              Deep focus. Clean thoughts. Frictionless work.
            </Text>
          </View>

          {/* Mode Switcher */}
          <View style={[styles.switcher, { backgroundColor: colors.soft, borderColor: colors.line }]}>
            <TouchableOpacity
              style={[
                styles.switchBtn,
                mode === 'pin' && [styles.switchBtnActive, { backgroundColor: colors.panel }],
              ]}
              onPress={() => {
                setMode('pin');
                setError('');
              }}
              activeOpacity={0.8}
            >
              <KeyRound size={16} color={mode === 'pin' ? colors.accent : colors.muted} />
              <Text
                style={[
                  styles.switchText,
                  { color: mode === 'pin' ? colors.ink : colors.muted },
                  mode === 'pin' && { fontWeight: '700' },
                ]}
              >
                PIN Login
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.switchBtn,
                mode === 'team' && [styles.switchBtnActive, { backgroundColor: colors.panel }],
              ]}
              onPress={() => {
                setMode('team');
                setError('');
              }}
              activeOpacity={0.8}
            >
              <Users size={16} color={mode === 'team' ? colors.accent : colors.muted} />
              <Text
                style={[
                  styles.switchText,
                  { color: mode === 'team' ? colors.ink : colors.muted },
                  mode === 'team' && { fontWeight: '700' },
                ]}
              >
                Team Login
              </Text>
            </TouchableOpacity>
          </View>

          {/* Form Card */}
          <View style={[styles.card, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            {error ? (
              <View style={[styles.errorBox, { backgroundColor: colors.soft, borderColor: colors.danger }]}>
                <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
              </View>
            ) : null}

            {mode === 'pin' ? (
              <>
                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.muted }]}>YOUR NAME</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: colors.soft, borderColor: colors.line, color: colors.ink },
                    ]}
                    placeholder="Enter your name"
                    placeholderTextColor={colors.muted}
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                    returnKeyType="next"
                    onFocus={() => handleFocusInput(80)}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.muted }]}>SECRET PIN</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: colors.soft, borderColor: colors.line, color: colors.ink },
                    ]}
                    placeholder="4-digit PIN"
                    placeholderTextColor={colors.muted}
                    value={pin}
                    onChangeText={setPin}
                    secureTextEntry
                    keyboardType="numeric"
                    maxLength={4}
                    returnKeyType="done"
                    onFocus={() => handleFocusInput(140)}
                    onSubmitEditing={handleLogin}
                  />
                </View>
              </>
            ) : (
              <>
                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.muted }]}>USERNAME</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: colors.soft, borderColor: colors.line, color: colors.ink },
                    ]}
                    placeholder="Enter username"
                    placeholderTextColor={colors.muted}
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    onFocus={() => handleFocusInput(100)}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.muted }]}>PASSWORD</Text>
                  <View style={styles.passwordWrapper}>
                    <TextInput
                      style={[
                        styles.input,
                        styles.passwordInput,
                        { backgroundColor: colors.soft, borderColor: colors.line, color: colors.ink },
                      ]}
                      placeholder="Enter password"
                      placeholderTextColor={colors.muted}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      returnKeyType="done"
                      onFocus={() => handleFocusInput(180)}
                      onSubmitEditing={handleLogin}
                    />
                    <TouchableOpacity
                      style={styles.eyeBtn}
                      onPress={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? (
                        <EyeOff size={18} color={colors.muted} />
                      ) : (
                        <Eye size={18} color={colors.muted} />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            )}

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.ink }]}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={colors.bg} />
              ) : (
                <>
                  <Text style={[styles.primaryBtnText, { color: colors.bg }]}>
                    Sign In
                  </Text>
                  <ArrowRight size={18} color={colors.bg} />
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Production Endpoint Info */}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 24,
    flexGrow: 1,
  },
  innerContainer: {
    width: '100%',
  },
  innerCentered: {
    flex: 1,
    justifyContent: 'center',
  },
  brandContainer: {
    alignItems: 'center',
    marginBottom: 28,
  },
  logoIcon: {
    width: 58,
    height: 58,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  brandTitle: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1,
  },
  tagline: {
    fontSize: 14,
    marginTop: 6,
    textAlign: 'center',
  },
  switcher: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    marginBottom: 20,
    borderWidth: 1,
  },
  switchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 8,
  },
  switchBtnActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  switchText: {
    fontSize: 13,
  },
  card: {
    padding: 22,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  field: {
    marginBottom: 18,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  input: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 16,
  },
  passwordWrapper: {
    position: 'relative',
    justifyContent: 'center',
  },
  passwordInput: {
    paddingRight: 48,
  },
  eyeBtn: {
    position: 'absolute',
    right: 14,
    padding: 8,
  },
  primaryBtn: {
    height: 54,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 6,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  apiIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 28,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  apiText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
