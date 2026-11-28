import { Notification } from '../models/Notification.js';
import { Config } from '../models/Config.js';
import { FcmToken } from '../models/FcmToken.js';
import { User } from '../models/User.js';
import {
  getPublicFirebaseConfig,
  registerFcmToken,
  unregisterFcmToken,
  sendNotificationToUser
} from '../services/firebaseService.js';

/**
 * GET /api/notifications
 * Get user's notifications and unread count
 */
export async function getNotifications(req, res) {
  try {
    const userId = req.user._id;
    const userName = req.user.name;
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);

    // Clean up any legacy solo self-action notifications from DB
    await Notification.deleteMany({
      userId,
      $or: [
        { 'data.actorId': String(userId) },
        ...(userName ? [{ 'data.actorName': userName }] : []),
        { 'data.entity': { $in: ['task', 'note', 'journal', 'crm'] } }
      ]
    }).catch(() => {});

    // Query active notifications (collaborations by others or system broadcasts)
    const query = {
      userId,
      'data.actorId': { $ne: String(userId) },
      ...(userName ? { 'data.actorName': { $ne: userName } } : {})
    };

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(query).sort({ createdAt: -1 }).limit(limit),
      Notification.countDocuments({ ...query, read: false })
    ]);

    res.json({
      notifications,
      unreadCount
    });
  } catch (err) {
    console.error('getNotifications error:', err);
    res.status(500).json({ message: 'Failed to fetch notifications.' });
  }
}

/**
 * PATCH /api/notifications/:id/read
 * Mark a single notification as read
 */
export async function markAsRead(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const notif = await Notification.findOneAndUpdate(
      { _id: id, userId },
      { read: true },
      { new: true }
    );

    if (!notif) {
      return res.status(404).json({ message: 'Notification not found.' });
    }

    const unreadCount = await Notification.countDocuments({ userId, read: false });

    res.json({ notification: notif, unreadCount });
  } catch (err) {
    console.error('markAsRead error:', err);
    res.status(500).json({ message: 'Failed to update notification.' });
  }
}

/**
 * POST /api/notifications/read-all
 * Mark all notifications for current user as read
 */
export async function markAllAsRead(req, res) {
  try {
    const userId = req.user._id;
    await Notification.updateMany({ userId, read: false }, { read: true });

    res.json({ success: true, unreadCount: 0 });
  } catch (err) {
    console.error('markAllAsRead error:', err);
    res.status(500).json({ message: 'Failed to mark all as read.' });
  }
}

/**
 * DELETE /api/notifications/:id
 * Delete a specific notification
 */
export async function deleteNotification(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const result = await Notification.deleteOne({ _id: id, userId });
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: 'Notification not found.' });
    }

    const unreadCount = await Notification.countDocuments({ userId, read: false });
    res.json({ success: true, unreadCount });
  } catch (err) {
    console.error('deleteNotification error:', err);
    res.status(500).json({ message: 'Failed to delete notification.' });
  }
}

/**
 * DELETE /api/notifications
 * Clear all notifications for current user
 */
export async function clearAllNotifications(req, res) {
  try {
    const userId = req.user._id;
    await Notification.deleteMany({ userId });

    res.json({ success: true, unreadCount: 0 });
  } catch (err) {
    console.error('clearAllNotifications error:', err);
    res.status(500).json({ message: 'Failed to clear notifications.' });
  }
}

/**
 * POST /api/notifications/fcm-token
 * Register or update FCM push registration token
 */
export async function saveFcmToken(req, res) {
  try {
    const { token, deviceType } = req.body;
    
    // FIX: Change req.user.id to req.user._id
    const userId = req.user._id; 

    if (!token) {
      return res.status(400).json({ error: 'Token is required' });
    }

    // Upsert the token: update if it exists, insert if it doesn't
    await FcmToken.findOneAndUpdate(
      { token: token },
      { 
        userId: userId, 
        deviceType: deviceType || 'web',
        updatedAt: Date.now()
      },
      { upsert: true, new: true }
    );

    res.status(200).json({ message: 'Device registered successfully' });
  } catch (error) {
    console.error('Error saving FCM token:', error);
    res.status(500).json({ error: 'Failed to register device' });
  }
}
/**
 * DELETE /api/notifications/fcm-token
 * Unregister FCM push token
 */
export async function removeFcmToken(req, res) {
  try {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({ message: 'Token is required.' });
    }

    await unregisterFcmToken(token);
    res.json({ success: true });
  } catch (err) {
    console.error('removeFcmToken error:', err);
    res.status(500).json({ message: 'Failed to unregister push token.' });
  }
}

/**
 * GET /api/notifications/config
 * Get public Firebase configuration for client SDK & service worker
 */
export async function getClientConfig(req, res) {
  try {
    const config = await getPublicFirebaseConfig();
    res.json(config);
  } catch (err) {
    console.error('getClientConfig error:', err);
    res.status(500).json({ message: 'Failed to retrieve push configuration.' });
  }
}

/**
 * POST /api/notifications/test
 * Send a test notification to verify FCM push & in-app delivery
 */
export async function sendTestNotification(req, res) {
  try {
    const userId = req.user._id;
    const result = await sendNotificationToUser(userId, {
      title: 'Test Notification 🔔',
      body: 'Your Firebase notification service is working properly!',
      type: 'system_update',
      data: { test: true, timestamp: Date.now() }
    });

    res.json({
      success: true,
      pushSent: Boolean(result?.pushSent),
      reason: result?.reason || (result?.pushSent ? null : 'No active device tokens found for user'),
      result
    });
  } catch (err) {
    console.error('sendTestNotification error:', err);
    res.status(500).json({ message: 'Failed to dispatch test notification.', error: err.message });
  }
}

/**
 * POST /api/admin/firebase-config
 * Configure Firebase credentials from Admin Panel
 */
export async function updateFirebaseConfig(req, res) {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Administrator privileges required.' });
    }

    const {
      enabled = true,
      projectId = '',
      clientEmail = '',
      privateKey = '',
      apiKey = '',
      authDomain = '',
      storageBucket = '',
      messagingSenderId = '',
      appId = '',
      vapidKey = ''
    } = req.body;

    const configDoc = await Config.findOneAndUpdate(
      { key: 'app' },
      {
        $set: {
          'firebaseConfig.enabled': Boolean(enabled),
          'firebaseConfig.projectId': projectId.trim(),
          'firebaseConfig.clientEmail': clientEmail.trim(),
          ...(privateKey.trim() ? { 'firebaseConfig.privateKey': privateKey.trim() } : {}),
          'firebaseConfig.apiKey': apiKey.trim(),
          'firebaseConfig.authDomain': authDomain.trim(),
          'firebaseConfig.storageBucket': storageBucket.trim(),
          'firebaseConfig.messagingSenderId': messagingSenderId.trim(),
          'firebaseConfig.appId': appId.trim(),
          'firebaseConfig.vapidKey': vapidKey.trim()
        }
      },
      { upsert: true, new: true }
    );

    res.json({
      success: true,
      firebaseConfig: {
        enabled: configDoc.firebaseConfig.enabled,
        projectId: configDoc.firebaseConfig.projectId,
        clientEmail: configDoc.firebaseConfig.clientEmail,
        hasPrivateKey: Boolean(configDoc.firebaseConfig.privateKey),
        apiKey: configDoc.firebaseConfig.apiKey,
        authDomain: configDoc.firebaseConfig.authDomain,
        storageBucket: configDoc.firebaseConfig.storageBucket,
        messagingSenderId: configDoc.firebaseConfig.messagingSenderId,
        appId: configDoc.firebaseConfig.appId,
        vapidKey: configDoc.firebaseConfig.vapidKey
      }
    });
  } catch (err) {
    console.error('updateFirebaseConfig error:', err);
    res.status(500).json({ message: 'Failed to update Firebase configuration.' });
  }
}

/**
 * GET /api/notifications/preferences
 * Get current user's notification preferences
 */
export async function getNotificationPreferences(req, res) {
  try {
    const user = await User.findById(req.user._id).select('prefs');
    const notifPrefs = user?.prefs?.notifications || {};

    res.json({
      success: true,
      preferences: {
        muted: Boolean(notifPrefs.muted),
        categories: {
          task_update: notifPrefs.categories?.task_update !== false,
          list_update: notifPrefs.categories?.list_update !== false,
          note_update: notifPrefs.categories?.note_update !== false,
          journal_update: notifPrefs.categories?.journal_update !== false,
          crm_update: notifPrefs.categories?.crm_update !== false,
          system_update: notifPrefs.categories?.system_update !== false
        }
      }
    });
  } catch (err) {
    console.error('getNotificationPreferences error:', err);
    res.status(500).json({ message: 'Failed to fetch notification preferences.' });
  }
}

/**
 * PUT /api/notifications/preferences
 * Update current user's notification preferences (muted and categories)
 */
export async function updateNotificationPreferences(req, res) {
  try {
    const { muted, categories } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (!user.prefs) user.prefs = {};
    if (!user.prefs.notifications) {
      user.prefs.notifications = {
        muted: false,
        categories: {
          task_update: true,
          list_update: true,
          note_update: true,
          journal_update: true,
          crm_update: true,
          system_update: true
        }
      };
    }

    if (muted !== undefined) {
      user.prefs.notifications.muted = Boolean(muted);
    }

    if (categories && typeof categories === 'object') {
      if (!user.prefs.notifications.categories) user.prefs.notifications.categories = {};
      const validCategories = ['task_update', 'list_update', 'note_update', 'journal_update', 'crm_update', 'system_update'];
      for (const cat of validCategories) {
        if (categories[cat] !== undefined) {
          user.prefs.notifications.categories[cat] = Boolean(categories[cat]);
        }
      }
    }

    user.markModified('prefs');
    await user.save();

    res.json({
      success: true,
      message: 'Notification preferences updated successfully.',
      preferences: user.prefs.notifications
    });
  } catch (err) {
    console.error('updateNotificationPreferences error:', err);
    res.status(500).json({ message: 'Failed to update notification preferences.' });
  }
}
