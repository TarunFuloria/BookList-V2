import admin from 'firebase-admin';
import { initializeApp, getApps, getApp, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import mongoose from 'mongoose';
import { Config } from '../models/Config.js';
import { FcmToken } from '../models/FcmToken.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { sendNotificationToConnectedUser } from './websocketService.js';

let firebaseApp = null;
let lastInitAttempt = 0;

/**
 * Safely get all initialized Firebase Admin apps across ESM and CommonJS
 */
function getActiveApps() {
  try {
    if (typeof getApps === 'function') {
      const apps = getApps();
      if (Array.isArray(apps)) return apps;
    }
  } catch {}
  if (admin && Array.isArray(admin.apps)) {
    return admin.apps;
  }
  return [];
}

/**
 * Safely get an already initialized Firebase Admin app
 */
function getExistingApp() {
  const apps = getActiveApps();
  if (apps.length > 0) {
    try {
      if (typeof getApp === 'function') return getApp();
    } catch {}
    return apps[0] || (admin && typeof admin.app === 'function' ? admin.app() : null);
  }
  return null;
}

/**
 * Safely initialize a new Firebase Admin app instance
 */
function initAdminApp(projectId, clientEmail, privateKey) {
  let credential = null;
  try {
    if (typeof cert === 'function') {
      credential = cert({ projectId, clientEmail, privateKey });
    }
  } catch {}
  if (!credential && admin?.credential?.cert) {
    credential = admin.credential.cert({ projectId, clientEmail, privateKey });
  }

  const options = credential ? { credential } : {};

  try {
    if (typeof initializeApp === 'function') {
      return initializeApp(options);
    }
  } catch {}

  if (admin && typeof admin.initializeApp === 'function') {
    return admin.initializeApp(options);
  }

  throw new Error('Unable to initialize Firebase Admin app: initializeApp is not available');
}

/**
 * Safely obtain Firebase Messaging service for an app
 */
function getMessagingService(app) {
  try {
    if (typeof getMessaging === 'function') {
      return app ? getMessaging(app) : getMessaging();
    }
  } catch {}

  if (admin && typeof admin.messaging === 'function') {
    return app ? admin.messaging(app) : admin.messaging();
  }

  throw new Error('Firebase Messaging service is not available');
}

// Default fallback service account credentials for mydeepwork project
const FALLBACK_ADMIN_CONFIG = {
  projectId: 'mydeepwork',
  clientEmail: 'firebase-adminsdk-fbsvc@mydeepwork.iam.gserviceaccount.com',
  privateKey: `-----BEGIN PRIVATE KEY-----
MIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQC+lh0sPbtLgYas
2vamDxQzxBvhG4dqAp4j76S8bBZhSmf8RStWc3PESf0WStoumIi8tVVxA8fz2F4U
3YYnYivg/ymMQN05atQyvdV5DN6oRg3FVFWTKkfw1l9tDDR7Hc1qnktOJtAKndOk
s7cBOU4e5NRZA/Cqb/AcXfaBWlOA1yICx/OMsL9Us6uI/Gnj1ul7VmKS4lZ44Tti
IYZX9jCI7Zzsv+J7OsRUWgP7znaguo88iNubYO+Qwu9vbT4Jln8WBCStVdmvldFd
FAmjPgsNr8IXL6v0IRZOHpCqqhNGWExbIqWFUUMxe0c60XgOpDssMn0qxD71kucf
tYqFOkVXAgMBAAECggEAEd0ihTaQuyjmtYYH72m4vt9nWOgKfx0ZXeHvos+jdgwS
Mhr4+cSe5GumTXQc/kLC3PlG4G3LzKc1A6dTP0Fxk8h8SE6ozbcd26xfztWuJb9R
5B3zBXUa7XqSfYyoJfrATyQ2MnBAjiDb/nNFOIKlYrpCeHN+Qo4fx0Y8Eu94peSa
4Vs7fRKBVr3qFL3PBj8Z/CpsKom8lUysXnfgZirfM6VeenKZBzcyeH3uXlKRcQON
a7k9nhhaqDrGOdjyi/5fLc1U4uKTdO95zPcgIfe6/URyeT08ti+Ku0J1dPeXPXrB
wPJOrPz9y04LujVjlFXP6wxxkqUnTO19cW3ytXPSaQKBgQDk+IK6BlcdusJQD8pA
72bb99CJpLDBCip+1Y/4mes26pkWjogNwf/j3mM8fD/54raoRURIP4C1b9HSCGn2
Ri8IT4cfEs2+lFcihQKwDuzz0t2txIgcc0IJpwRRChITuc70R5VVfdEMQxw5c6lM
VMXbo8T5g4GlQdiarlYqShYS3wKBgQDVFaEE+W9KtqObXGrTil0b5rSLN0fzcuX7
RTfpBZDlFECc9prfIQ9MWvhK1sqD9JotMKBO2ITPcDIkl9dcFsxiusU6qQWoOt8p
dcR4WibVolJ0cAFn81Ovpnn3Td4ihmAwCFM6H7pGvcH0BPgoGRQoVXOfGWzYx7Sd
i4HOpudUiQKBgCf0ZXtol9MMP9QQrU5feCdyOuWJ434L9BZl1dWfpjfTABu7i2o7
LBfrOo3XcKJ+OTlrvNqOmjsO5CIuba8X2CUvG3kEovpakEnpw+pM8HQrm5sy7D1q
r19X0Z0CkNz4U3C0/Q4KAmyNWWN9F1HGiTAmh7yygfEAaHe1bDu86dUpAoGAXGuC
KE8rtyMaOQNPjirgEX7x5cP3YB8Aowg1pMr2OnWbRLktGQQUx5BZStR4h90qldkW
XrxIdlR6WybEkLuOsG/DpZqzynCmZCwhJ/YqC9TYoIoIAhcmv/ObyOisJRtVUt/5
gSdLuu0I15bkLzgZZxkRCfuUGz4bF43vojr/8MkCgYBv5uw+TxMUtFS3hgp8C8ep
t3T2yja92qFDBaOsWc9zs9AlsZ35zKPKHa/B43UmUEBY8U+lnMTx2k2CctHUUE8o
m2M/ryYQr7mVMDjCWf8sViKa6AlxFy5mMISUJywB2Qonf3AfmNjFnUcaGe5i+inU
guv+4mcLh6m9IwecL5DZrQ==
-----END PRIVATE KEY-----`
};

/**
 * Helper to normalize private key string from env or config
 */
function normalizePrivateKey(key) {
  if (!key || typeof key !== 'string') return '';
  let cleaned = key.trim();
  if ((cleaned.startsWith('"') && cleaned.endsWith('"')) || (cleaned.startsWith("'") && cleaned.endsWith("'"))) {
    cleaned = cleaned.slice(1, -1);
  }
  return cleaned.replace(/\\n/g, '\n').trim();
}

/**
 * Initialize or get Firebase Admin App instance
 */
export async function getFirebaseAdmin() {
  if (firebaseApp) return firebaseApp;

  // Debounce re-initialization if attempted within last 10 seconds
  const now = Date.now();
  if (now - lastInitAttempt < 10000) {
    const existing = getExistingApp();
    if (existing) return existing;
  }
  lastInitAttempt = now;

  // 1. Try environment variables
  const envProjectId = process.env.FIREBASE_PROJECT_ID;
  const envClientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const envPrivateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);

  if (envProjectId && envClientEmail && envPrivateKey) {
    try {
      const active = getActiveApps();
      if (active.length === 0) {
        firebaseApp = initAdminApp(envProjectId, envClientEmail, envPrivateKey);
        console.log('[Firebase Admin] Initialized via environment credentials for project:', envProjectId);
      } else {
        firebaseApp = getExistingApp();
      }
      return firebaseApp;
    } catch (err) {
      console.warn('[Firebase Admin] Env initialization failed:', err.message);
    }
  }

  // 2. Try database Config
  if (mongoose.connection.readyState === 1) {
    try {
      const configDoc = await Config.findOne({ key: 'app' });
      const fb = configDoc?.firebaseConfig;
      if (fb && fb.enabled && fb.projectId && fb.clientEmail && fb.privateKey) {
        const privateKey = normalizePrivateKey(fb.privateKey);
        const active = getActiveApps();
        if (active.length === 0) {
          firebaseApp = initAdminApp(fb.projectId, fb.clientEmail, privateKey);
          console.log('[Firebase Admin] Initialized via DB Config for project:', fb.projectId);
        } else {
          firebaseApp = getExistingApp();
        }
        return firebaseApp;
      }
    } catch (err) {
      console.warn('[Firebase Admin] DB config initialization failed:', err.message);
    }
  }

  // 3. Fallback to default project credentials
  if (FALLBACK_ADMIN_CONFIG.projectId && FALLBACK_ADMIN_CONFIG.clientEmail && FALLBACK_ADMIN_CONFIG.privateKey) {
    try {
      const active = getActiveApps();
      if (active.length === 0) {
        firebaseApp = initAdminApp(
          FALLBACK_ADMIN_CONFIG.projectId,
          FALLBACK_ADMIN_CONFIG.clientEmail,
          FALLBACK_ADMIN_CONFIG.privateKey
        );
        console.log('[Firebase Admin] Initialized via default project credentials for:', FALLBACK_ADMIN_CONFIG.projectId);
      } else {
        firebaseApp = getExistingApp();
      }
      return firebaseApp;
    } catch (err) {
      console.warn('[Firebase Admin] Fallback initialization failed:', err.message);
    }
  }

  return getExistingApp();
}

/**
 * Get public Firebase configuration for client SDK & service worker
 */
export async function getPublicFirebaseConfig() {
  let dbConfig = null;
  if (mongoose.connection.readyState === 1) {
    try {
      const configDoc = await Config.findOne({ key: 'app' });
      dbConfig = configDoc?.firebaseConfig;
    } catch {}
  }

  const projectId = dbConfig?.projectId || process.env.FIREBASE_PROJECT_ID || 'mydeepwork';
  const apiKey = dbConfig?.apiKey || process.env.FIREBASE_API_KEY || (projectId === 'mydeepwork' ? 'AIzaSyBNoj9zU9qLkPrf6y4K2K_Mss9K6lXoluM' : '');
  const messagingSenderId = dbConfig?.messagingSenderId || process.env.FIREBASE_MESSAGING_SENDER_ID || (projectId === 'mydeepwork' ? '579032680463' : '');
  const appId = dbConfig?.appId || process.env.FIREBASE_APP_ID || (projectId === 'mydeepwork' ? '1:579032680463:web:57ad7f30a915dd27ca7b7a' : '');
  const vapidKey = dbConfig?.vapidKey || process.env.FIREBASE_VAPID_KEY || (projectId === 'mydeepwork' ? 'BMTIadmPFq_jILEbCiTA2LOb3UqcATYrZ8_zCaJb9VC4Md4EKtvEGHwtmYdNS36Wls77eKtBhVJSFg78eVHaeAE' : '');
  const authDomain = dbConfig?.authDomain || process.env.FIREBASE_AUTH_DOMAIN || (projectId ? `${projectId}.firebaseapp.com` : 'mydeepwork.firebaseapp.com');
  const storageBucket = dbConfig?.storageBucket || process.env.FIREBASE_STORAGE_BUCKET || (projectId === 'mydeepwork' ? 'mydeepwork.firebasestorage.app' : (projectId ? `${projectId}.appspot.com` : ''));

  const isConfigured = Boolean(apiKey && projectId && messagingSenderId && appId);

  const missingFields = [];
  if (!apiKey) missingFields.push('FIREBASE_API_KEY');
  if (!projectId) missingFields.push('FIREBASE_PROJECT_ID');
  if (!messagingSenderId) missingFields.push('FIREBASE_MESSAGING_SENDER_ID');
  if (!appId) missingFields.push('FIREBASE_APP_ID');
  if (!vapidKey) missingFields.push('FIREBASE_VAPID_KEY');

  return {
    isConfigured,
    enabled: dbConfig?.enabled !== false && isConfigured,
    missingFields,
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    vapidKey
  };
}

/**
 * Register or update an FCM token for a user
 */
export async function registerFcmToken(userId, { token, userAgent = '', platform = 'web' }) {
  if (!userId || !token) return null;
  if (mongoose.connection.readyState !== 1) {
    return { userId, token, userAgent, platform };
  }

  const updated = await FcmToken.findOneAndUpdate(
    { token },
    {
      userId,
      token,
      userAgent: userAgent.slice(0, 200),
      platform: ['web', 'android', 'ios'].includes(platform) ? platform : 'web',
      lastUsedAt: new Date()
    },
    { upsert: true, new: true }
  );

  return updated;
}

/**
 * Unregister an FCM token (e.g. on logout or permissions revoked)
 */
export async function unregisterFcmToken(token) {
  if (!token) return false;
  if (mongoose.connection.readyState !== 1) return true;
  const res = await FcmToken.deleteOne({ token });
  return res.deletedCount > 0;
}

/**
 * In-memory debounce cache to prevent duplicate notifications dispatched within 5 seconds
 * for the exact same user and event (e.g. concurrent HTTP saves, WebSocket + polling triggers).
 */
const recentNotificationDispatches = new Map();

function isDuplicateNotification(userId, title, body, data) {
  const sid = data?.sid || data?.entity || '';
  const action = data?.action || '';
  const key = `${userId}:${title}:${body}:${sid}:${action}`;
  const now = Date.now();
  const lastTime = recentNotificationDispatches.get(key);
  if (lastTime && now - lastTime < 5000) {
    return true;
  }
  recentNotificationDispatches.set(key, now);

  // Periodic pruning of entries older than 30s
  if (recentNotificationDispatches.size > 200) {
    for (const [k, time] of recentNotificationDispatches.entries()) {
      if (now - time > 30000) {
        recentNotificationDispatches.delete(k);
      }
    }
  }
  return false;
}

import { enqueueNotification } from './notificationQueue.js';

/**
 * Send notification to a specific user via the asynchronous notification queue.
 * Guarantees throttled worker concurrency, queue deduplication, and non-blocking execution.
 */
export async function sendNotificationToUser(userId, { title, body, type = 'system_update', data = {} }, options = {}) {
  if (!userId || !title || !body) return null;

  // Never notify a user for their own actions
  if (data?.actorId && String(data.actorId) === String(userId)) {
    return null;
  }

  if (options.immediate) {
    return processDirectNotification(userId, { title, body, type, data });
  }

  return enqueueNotification(userId, { title, body, type, data }, options);
}

/**
 * Core worker execution: saves in-app record and triggers FCM push.
 */
export async function processDirectNotification(userId, { title, body, type = 'system_update', data = {} }) {
  if (!userId || !title || !body) return null;

  // Never notify a user for their own actions
  if (data?.actorId && String(data.actorId) === String(userId)) {
    return null;
  }

  // Deduplicate rapid identical dispatches to prevent duplicate notifications
  if (isDuplicateNotification(userId, title, body, data)) {
    console.log(`[Notification] Suppressed duplicate notification for user ${userId}: "${title}"`);
    return {
      success: true,
      duplicateSuppressed: true,
      pushSent: false
    };
  }

  // Retrieve user notification preferences (mute / enabled categories)
  let notifPrefs = null;
  if (mongoose.connection.readyState === 1) {
    try {
      const user = await User.findById(userId).select('prefs').lean();
      notifPrefs = user?.prefs?.notifications;
    } catch (prefErr) {
      console.warn('[Notification] Error checking user notification prefs:', prefErr.message);
    }
  }

  // 1. Record in-app notification in MongoDB (Always recorded so system entries are never lost)
  let savedNotification = null;
  if (mongoose.connection.readyState === 1) {
    try {
      savedNotification = await Notification.create({
        userId,
        title: title.slice(0, 120),
        body: body.slice(0, 300),
        type,
        data,
        read: false
      });
    } catch (err) {
      console.error('[Notification] Failed to save in-app record:', err.message);
    }
  }

  // Real-time dispatch over WebSocket to all active browser & app connections
  if (savedNotification) {
    try {
      sendNotificationToConnectedUser(userId, savedNotification);
    } catch (wsErr) {
      console.warn('[Notification] Failed to dispatch via WebSocket:', wsErr.message);
    }
  }

  // Check user preferences for BROWSER push notifications:
  // Note: The mute toggle is strictly for browser push alerts, not for system notification records.
  if (notifPrefs) {
    if (notifPrefs.muted) {
      return {
        success: true,
        notification: savedNotification,
        pushSent: false,
        reason: 'Browser notifications are muted by user preference'
      };
    }
    if (notifPrefs.categories && notifPrefs.categories[type] === false) {
      return {
        success: true,
        notification: savedNotification,
        pushSent: false,
        reason: `Browser push disabled for category: ${type}`
      };
    }
  }

  // 2. Fetch all registered FCM tokens for this user
  let tokens = [];
  if (mongoose.connection.readyState === 1) {
    try {
      const tokenDocs = await FcmToken.find({ userId });
      tokens = [...new Set(tokenDocs.map(t => t.token).filter(Boolean))];
    } catch (err) {
      console.error('[Notification] Failed to query FCM tokens:', err.message);
    }
  }

  if (tokens.length === 0) {
    return {
      success: true,
      notification: savedNotification,
      pushSent: false,
      reason: 'No active device tokens found for user'
    };
  }

  // 3. Send Push via Firebase Admin
  try {
    const app = await getFirebaseAdmin();
    if (!app) {
      return {
        success: true,
        notification: savedNotification,
        pushSent: false,
        reason: 'Firebase Admin is not configured or offline'
      };
    }

    const payload = {
      tokens,
      notification: {
        title,
        body,
        imageUrl: 'https://mydeepwork.in/favicon.png'
      },
      data: {
        notificationId: savedNotification ? String(savedNotification._id) : '',
        type,
        click_action: '/',
        url: '/',
        createdAt: String(Date.now()),
        ...Object.fromEntries(
          Object.entries(data || {}).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)])
        )
      },
      android: {
        priority: 'high',
        collapseKey: type || 'system_update',
        ttl: 86400 * 1000,
        notification: {
          color: '#10B981',
          channelId: 'default',
          icon: 'notification_icon',
          imageUrl: 'https://mydeepwork.in/favicon.png',
          defaultSound: true,
          defaultVibrateTimings: true,
          priority: 'max',
          visibility: 'public',
          clickAction: 'OPEN_APP',
          tag: savedNotification ? String(savedNotification._id) : (data?.sid || type || 'system_update')
        }
      },
      apns: {
        headers: {
          'apns-priority': '10'
        },
        payload: {
          aps: {
            contentAvailable: true,
            sound: 'default',
            badge: 1
          }
        }
      },
      webpush: {
        notification: {
          title,
          body,
          icon: '/favicon.png',
          badge: '/favicon.png',
          tag: type || 'mydeepwork_update',
          renotify: true
        },
        fcmOptions: {
          link: '/'
        }
      }
    };

    const messaging = getMessagingService(app);
    const response = await messaging.sendEachForMulticast(payload);

    // 4. Prune unregistered / stale tokens
    if (response && response.failureCount > 0 && Array.isArray(response.responses)) {
      const tokensToRemove = [];
      response.responses.forEach((resp, idx) => {
        if (!resp.success) {
          const errorCode = resp.error?.code;
          if (
            errorCode === 'messaging/registration-token-not-registered' ||
            errorCode === 'messaging/invalid-registration-token'
          ) {
            tokensToRemove.push(tokens[idx]);
          }
        }
      });

      if (tokensToRemove.length > 0 && mongoose.connection.readyState === 1) {
        await FcmToken.deleteMany({ token: { $in: tokensToRemove } });
        console.log(`[Notification] Cleaned up ${tokensToRemove.length} stale FCM token(s).`);
      }
    }

    return {
      success: true,
      notification: savedNotification,
      pushSent: true,
      successCount: response.successCount,
      failureCount: response.failureCount
    };
  } catch (err) {
    console.error('[Notification] Firebase Push dispatch error:', err.message);
    return {
      success: true,
      notification: savedNotification,
      pushSent: false,
      error: err.message
    };
  }
}

/**
 * High-level helper to automatically trigger notifications whenever user data changes
 */
export async function notifyDataChange(userId, { entity, action, name = '', listName = '', details = '', metadata = {} }) {
  if (!userId) return null;

  // Never notify a user for their own actions
  if (metadata?.actorId && String(metadata.actorId) === String(userId)) {
    return null;
  }

  let title = 'Data Updated';
  let body = details || 'Your workspace data has been updated.';
  let type = 'system_update';

  switch (entity) {
    case 'task':
      type = 'task_update';
      if (action === 'added') {
        title = 'Task Added';
        body = `Added "${name}"${listName ? ` to ${listName}` : ''}`;
      } else if (action === 'completed') {
        title = 'Task Completed';
        body = `Completed "${name}"${listName ? ` in ${listName}` : ''}`;
      } else if (action === 'uncompleted') {
        title = 'Task Reopened';
        body = `Reopened "${name}" in ${listName || 'your list'}`;
      } else if (action === 'deleted') {
        title = 'Task Removed';
        body = `Deleted task "${name}"`;
      } else {
        title = 'Task Updated';
        body = `Updated "${name}"${listName ? ` in ${listName}` : ''}`;
      }
      break;

    case 'list':
      type = 'list_update';
      if (action === 'created') {
        title = 'New List Created';
        body = `Created list "${name}"`;
      } else if (action === 'deleted') {
        title = 'List Deleted';
        body = `Deleted list "${name}"`;
      } else {
        title = 'List Updated';
        body = `Updated list "${name}"`;
      }
      break;

    case 'note':
      type = 'note_update';
      if (action === 'created') {
        title = 'New Note Created';
        body = `Created note "${name || 'Untitled Note'}"`;
      } else if (action === 'saved') {
        title = 'Note Saved';
        body = `Saved changes to "${name || 'Untitled Note'}"`;
      } else if (action === 'deleted') {
        title = 'Note Deleted';
        body = `Deleted note "${name || 'Untitled Note'}"`;
      }
      break;

    case 'journal':
      type = 'journal_update';
      title = 'Journal Reflection Logged';
      body = `Reflection and mood saved for ${name || 'today'}`;
      break;

    case 'crm':
      type = 'crm_update';
      if (action === 'member_created') {
        title = 'CRM Member Added';
        body = `Added "${name}" to ${details || 'CRM Pipeline'}`;
      } else if (action === 'member_updated') {
        title = 'CRM Member Updated';
        body = `Updated details for "${name}"`;
      } else if (action === 'session_added') {
        title = 'CRM Session Note Added';
        body = `Added session note for "${name}"`;
      } else if (action === 'followup_added') {
        title = 'CRM Follow-Up Scheduled';
        body = `Scheduled follow-up for "${name}"`;
      }
      break;

    case 'bookmarks':
      type = 'bookmark_update';
      if (action === 'joined') {
        title = 'Bookmarks Collaborator Joined';
        body = details || `A collaborator joined your shared bookmark page`;
      } else {
        title = 'Shared Bookmarks Updated';
        body = details || `Shared bookmarks were updated by another collaborator`;
      }
      break;

    case 'shared':
      type = 'list_update';
      if (action === 'joined') {
        title = 'Collaborator Joined';
        body = details || `A collaborator joined your shared item`;
      } else {
        title = 'Shared Item Updated';
        body = details || `A shared item was modified by another collaborator`;
      }
      break;

    default:
      type = 'system_update';
      title = 'Data Updated';
      body = details || 'Your workspace records have been updated';
  }

  return sendNotificationToUser(userId, {
    title,
    body,
    type,
    data: { entity, action, name, listName, ...metadata }
  });
}
