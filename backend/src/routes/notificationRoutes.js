import express from 'express';
import {
  getNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
  saveFcmToken,
  removeFcmToken,
  getClientConfig,
  sendTestNotification,
  updateFirebaseConfig,
  getNotificationPreferences,
  updateNotificationPreferences
} from '../controllers/notificationController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Public web config for client SDK & service worker
router.get('/config', getClientConfig);

// Protected endpoints for authenticated users
router.use(protect);

router.get('/', getNotifications);
router.get('/preferences', getNotificationPreferences);
router.put('/preferences', updateNotificationPreferences);
router.patch('/:id/read', markAsRead);
router.post('/read-all', markAllAsRead);
router.delete('/:id', deleteNotification);
router.delete('/', clearAllNotifications);
router.post('/fcm-token', saveFcmToken);
router.delete('/fcm-token', removeFcmToken);
router.post('/test', sendTestNotification);

// Admin-only: update Firebase config credentials
router.post('/admin/config', adminOnly, updateFirebaseConfig);

export default router;
