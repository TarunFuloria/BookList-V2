import { initializeApp, getApps, getApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';
import { notificationAPI } from './api';

let firebaseApp = null;
let messagingInstance = null;
let swRegistration = null;
let cachedConfig = null;

const FALLBACK_CONFIG = {
  apiKey: 'AIzaSyBNoj9zU9qLkPrf6y4K2K_Mss9K6lXoluM',
  authDomain: 'mydeepwork.firebaseapp.com',
  projectId: 'mydeepwork',
  storageBucket: 'mydeepwork.firebasestorage.app',
  messagingSenderId: '579032680463',
  appId: '1:579032680463:web:57ad7f30a915dd27ca7b7a',
  vapidKey: 'BMTIadmPFq_jILEbCiTA2LOb3UqcATYrZ8_zCaJb9VC4Md4EKtvEGHwtmYdNS36Wls77eKtBhVJSFg78eVHaeAE'
};

/**
 * Fetch public config and initialize Firebase Messaging
 */
export async function initFirebasePush(onMessageReceived) {
  try {
    const supported = await isSupported().catch(() => false);
    if (!supported || !('serviceWorker' in navigator) || !('Notification' in window)) {
      return { supported: false, reason: 'Push notifications are not supported in this browser environment.' };
    }

    let config = null;
    try {
      config = await notificationAPI.getConfig();
    } catch {}

    const resolvedConfig = {
      apiKey: config?.apiKey || FALLBACK_CONFIG.apiKey,
      authDomain: config?.authDomain || FALLBACK_CONFIG.authDomain,
      projectId: config?.projectId || FALLBACK_CONFIG.projectId,
      storageBucket: config?.storageBucket || FALLBACK_CONFIG.storageBucket,
      messagingSenderId: config?.messagingSenderId || FALLBACK_CONFIG.messagingSenderId,
      appId: config?.appId || FALLBACK_CONFIG.appId,
      vapidKey: config?.vapidKey || FALLBACK_CONFIG.vapidKey
    };
    cachedConfig = resolvedConfig;

    // Initialize or retrieve app
    if (!getApps().length) {
      firebaseApp = initializeApp({
        apiKey: resolvedConfig.apiKey,
        authDomain: resolvedConfig.authDomain,
        projectId: resolvedConfig.projectId,
        storageBucket: resolvedConfig.storageBucket,
        messagingSenderId: resolvedConfig.messagingSenderId,
        appId: resolvedConfig.appId
      });
    } else {
      firebaseApp = getApp();
    }

    // Register Firebase Service Worker for background message handling
    swRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/'
    });

    // Pass configuration to Service Worker
    const sendConfigToSw = (reg) => {
      const sw = reg.active || reg.installing || reg.waiting;
      if (sw) {
        sw.postMessage({
          type: 'FIREBASE_CONFIG',
          config: {
            apiKey: resolvedConfig.apiKey,
            authDomain: resolvedConfig.authDomain,
            projectId: resolvedConfig.projectId,
            storageBucket: resolvedConfig.storageBucket,
            messagingSenderId: resolvedConfig.messagingSenderId,
            appId: resolvedConfig.appId
          }
        });
      }
    };

    if (swRegistration.active) {
      sendConfigToSw(swRegistration);
    } else {
      swRegistration.addEventListener('updatefound', () => {
        sendConfigToSw(swRegistration);
      });
    }

    messagingInstance = getMessaging(firebaseApp);

    // Set up foreground message listener
    if (typeof onMessageReceived === 'function') {
      onMessage(messagingInstance, (payload) => {
        console.log('[FCM] Foreground notification received:', payload);
        onMessageReceived(payload);
      });
    }

    // Auto-register device token if permission is already granted
    let token = null;
    if (Notification.permission === 'granted') {
      try {
        const activeReg = await navigator.serviceWorker.ready;
        token = await getToken(messagingInstance, {
          vapidKey: cachedConfig?.vapidKey || FALLBACK_CONFIG.vapidKey,
          serviceWorkerRegistration: activeReg || swRegistration
        });
        if (token) {
          await notificationAPI.saveFcmToken(token, 'web');
          localStorage.setItem('fcm_token', token);
          console.log('[FCM] Device token registered automatically on mount');
        }
      } catch (tokenErr) {
        console.warn('[FCM] Auto-register token warning:', tokenErr.message);
      }
    }

    return {
      supported: true,
      configured: true,
      permission: Notification.permission,
      token
    };
  } catch (err) {
    console.warn('[Firebase] Initialization error:', err);
    return {
      supported: true,
      configured: false,
      error: err.message
    };
  }
}

/**
 * Request notification permission from user and register FCM device token
 */
export async function requestPushPermission() {
  if (!('Notification' in window)) {
    throw new Error('This browser does not support desktop notifications.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { granted: false, permission };
  }

  if (!messagingInstance || !swRegistration) {
    const initRes = await initFirebasePush();
    if (!initRes.configured) {
      return {
        granted: true,
        permission,
        token: null,
        error: initRes.error || initRes.reason || 'Firebase Push Messaging could not be initialized in this browser.'
      };
    }
  }

  try {
    const activeReg = await navigator.serviceWorker.ready;
    const token = await getToken(messagingInstance, {
      vapidKey: cachedConfig?.vapidKey || FALLBACK_CONFIG.vapidKey,
      serviceWorkerRegistration: activeReg || swRegistration
    });

    if (token) {
      await notificationAPI.saveFcmToken(token, 'web');
      localStorage.setItem('fcm_token', token);
      return { granted: true, permission, token };
    } else {
      return {
        granted: true,
        permission,
        token: null,
        error: 'Browser returned empty token. Please restart Brave browser to finalize push services registration.'
      };
    }
  } catch (err) {
    console.warn('[Firebase] getToken error:', err);
    let isBrave = false;
    try {
      if (navigator.brave && typeof navigator.brave.isBrave === 'function') {
        isBrave = await navigator.brave.isBrave();
      }
    } catch {}

    let msg = err.message || 'Push registration failed';
    if (isBrave || msg.toLowerCase().includes('push service error') || msg.toLowerCase().includes('registration failed') || msg.toLowerCase().includes('aborted')) {
      msg = `In Brave browser, after toggling "Use Google services for push messaging" in brave://settings/privacy, you MUST restart Brave (close all Brave windows and reopen) for push alerts to start.`;
    }
    return { granted: true, permission, error: msg };
  }
}

/**
 * Check current notification permission
 */
export function getPushPermissionState() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission; // 'default' | 'granted' | 'denied'
}

// Convenient alias for requesting permission & registering FCM token
export const enableNotifications = requestPushPermission;