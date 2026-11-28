import * as ExpoHaptics from 'expo-haptics';

/**
 * Safe Haptics wrapper for Android & iOS.
 * On some Android devices and emulators, Haptic methods are unavailable or reject.
 * This wrapper guarantees that all calls are safely handled without unhandled promise rejections.
 */
export const Haptics = {
  selectionAsync: async () => {
    try {
      if (typeof ExpoHaptics?.selectionAsync === 'function') {
        await ExpoHaptics.selectionAsync().catch(() => {});
      }
    } catch {}
  },
  impactAsync: async (style = ExpoHaptics?.ImpactFeedbackStyle?.Light) => {
    try {
      if (typeof ExpoHaptics?.impactAsync === 'function') {
        await ExpoHaptics.impactAsync(style).catch(() => {});
      }
    } catch {}
  },
  notificationAsync: async (type = ExpoHaptics?.NotificationFeedbackType?.Success) => {
    try {
      if (typeof ExpoHaptics?.notificationAsync === 'function') {
        await ExpoHaptics.notificationAsync(type).catch(() => {});
      }
    } catch {}
  },
  ImpactFeedbackStyle: ExpoHaptics?.ImpactFeedbackStyle || {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy'
  },
  NotificationFeedbackType: ExpoHaptics?.NotificationFeedbackType || {
    Success: 'success',
    Warning: 'warning',
    Error: 'error'
  }
};

export default Haptics;
