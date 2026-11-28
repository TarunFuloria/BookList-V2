let Notifications = null;
try {
  Notifications = require('expo-notifications');
} catch (e) {
  console.warn('[NotificationService] expo-notifications not loaded:', e?.message || e);
}

import { Platform, Linking } from 'react-native';
import { notificationAPI } from './api';

// Configure notification behavior for incoming alerts
if (Notifications && typeof Notifications.setNotificationHandler === 'function') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  } catch (e) {
    console.warn('[NotificationService] setNotificationHandler warning:', e);
  }
}

/**
 * Initialize notification channels, request permissions, and register push token
 */
export const initNotifications = async () => {
  if (!Notifications) {
    console.log('[NotificationService] Notifications module not available; relying on in-app alerts.');
    return false;
  }
  try {
    // 1. Android Notification Channel setup with MAX priority
    if (Platform.OS === 'android' && typeof Notifications.setNotificationChannelAsync === 'function') {
      try {
        const importance = Notifications.AndroidImportance?.MAX ?? Notifications.AndroidImportance?.HIGH ?? 5;
        await Notifications.setNotificationChannelAsync('default', {
          name: 'General Updates',
          importance,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#10B981',
          lockscreenVisibility: Notifications.AndroidNotificationVisibility?.PUBLIC ?? 1,
          showBadge: true,
          bypassDnd: false,
        });
      } catch (chErr) {
        console.warn('[NotificationService] Channel setup error:', chErr);
      }
    }

    // 2. Request permissions
    if (typeof Notifications.getPermissionsAsync !== 'function') return false;
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted' && typeof Notifications.requestPermissionsAsync === 'function') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('[NotificationService] Push notification permissions not granted.');
      return false;
    }

    // 3. Register push token with backend
    try {
      let pushToken = null;
      if (typeof Notifications.getDevicePushTokenAsync === 'function') {
        try {
          const tokenRes = await Notifications.getDevicePushTokenAsync();
          pushToken = tokenRes?.data;
          console.log('[NotificationService] Native FCM push token obtained:', pushToken ? `${pushToken.substring(0, 15)}...` : 'null');
        } catch (fcmErr) {
          console.warn('[NotificationService] getDevicePushTokenAsync failed:', fcmErr?.message || fcmErr);
        }
      }
      if (!pushToken && typeof Notifications.getExpoPushTokenAsync === 'function') {
        try {
          const expoRes = await Notifications.getExpoPushTokenAsync();
          pushToken = expoRes?.data;
          console.log('[NotificationService] Expo push token obtained:', pushToken);
        } catch (expoErr) {
          console.warn('[NotificationService] getExpoPushTokenAsync failed:', expoErr?.message || expoErr);
        }
      }

      if (pushToken) {
        console.log('[NotificationService] Saving FCM push token to backend...');
        await notificationAPI.saveFcmToken({
          token: pushToken,
          deviceType: Platform.OS
        });
        console.log('[NotificationService] FCM token saved to backend successfully.');
      } else {
        console.warn('[NotificationService] No push token acquired. Remote background notifications will not arrive until Firebase config is loaded.');
      }
    } catch (tokenErr) {
      console.warn('[NotificationService] Push token registration warning:', tokenErr);
    }

    return true;
  } catch (err) {
    console.warn('[NotificationService] init error:', err);
    return false;
  }
};

/**
 * Display a live system notification immediately on the device notification panel (status bar & drawer)
 */
export const presentDeviceNotification = async ({ id, title, body, data = {} }) => {
  if (!Notifications || typeof Notifications.scheduleNotificationAsync !== 'function') {
    return;
  }
  try {
    const priority = Notifications.AndroidNotificationPriority ? Notifications.AndroidNotificationPriority.HIGH : undefined;
    const identifier = id ? String(id) : (data?.notificationId ? String(data.notificationId) : undefined);
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: title || 'MyDeepWork Notification',
        body: body || 'You have a new update.',
        data,
        color: '#10B981',
        priority
      },
      trigger: null
    });
  } catch (err) {
    console.warn('[NotificationService] scheduleNotification error:', err);
  }
};

/**
 * Open Android system app settings so user can allow "Unrestricted" background battery activity
 */
export const openBatteryOptimizationSettings = async () => {
  try {
    await Linking.openSettings();
  } catch (err) {
    console.warn('[NotificationService] openSettings error:', err);
  }
};
