import React from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';

export const Toast = () => {
  const { toastMessage, colors } = useApp();
  const insets = useSafeAreaInsets();

  if (!toastMessage) return null;

  return (
    <View
      style={[
        styles.toastWrapper,
        { bottom: Math.max(insets.bottom + 65, 80) },
      ]}
      pointerEvents="none"
    >
      <View style={[styles.toast, { backgroundColor: colors.ink }]}>
        <Text style={[styles.text, { color: colors.bg }]}>
          {toastMessage}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  toastWrapper: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 9999,
  },
  toast: {
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 6,
    maxWidth: '90%',
  },
  text: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
