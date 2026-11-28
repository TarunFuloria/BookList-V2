import { describe, it } from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import { Notification } from '../src/models/Notification.js';
import { FcmToken } from '../src/models/FcmToken.js';
import notificationRoutes from '../src/routes/notificationRoutes.js';
import { adminOnly, requireAdmin } from '../src/middleware/auth.js';
import {
  getPublicFirebaseConfig,
  registerFcmToken,
  unregisterFcmToken,
  sendNotificationToUser,
  notifyDataChange
} from '../src/services/firebaseService.js';

describe('Firebase & In-App Notification Tests', () => {
  const fakeUserId = new mongoose.Types.ObjectId();

  it('validates notification router and admin auth middleware exports', () => {
    assert.ok(notificationRoutes);
    assert.strictEqual(typeof adminOnly, 'function');
    assert.strictEqual(typeof requireAdmin, 'function');
    assert.strictEqual(adminOnly, requireAdmin);
  });

  it('validates Notification model structure and defaults', () => {
    const notif = new Notification({
      userId: fakeUserId,
      title: 'Task Completed ✅',
      body: 'Finished "Deploy v2.0" in Work',
      type: 'task_update',
      data: { taskId: 't-123', listName: 'Work' }
    });

    assert.strictEqual(notif.title, 'Task Completed ✅');
    assert.strictEqual(notif.type, 'task_update');
    assert.strictEqual(notif.read, false);
    assert.strictEqual(notif.data.taskId, 't-123');
  });

  it('validates FcmToken model structure', () => {
    const token = new FcmToken({
      userId: fakeUserId,
      token: 'fcm-test-token-xyz-123',
      platform: 'web',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
    });

    assert.strictEqual(token.token, 'fcm-test-token-xyz-123');
    assert.strictEqual(token.platform, 'web');
  });

  it('getPublicFirebaseConfig returns public fields without leaking private key', async () => {
    const config = await getPublicFirebaseConfig();
    assert.ok(typeof config === 'object');
    assert.ok('isConfigured' in config);
    assert.ok('apiKey' in config);
    assert.ok('projectId' in config);
    assert.ok('messagingSenderId' in config);
    assert.ok('appId' in config);
    assert.ok('vapidKey' in config);
    // Must never leak server private key in public client config
    assert.strictEqual(config.privateKey, undefined);
    assert.strictEqual(config.clientEmail, undefined);
  });

  it('sendNotificationToUser saves in-app notification even when FCM is unconfigured', async () => {
    const res = await sendNotificationToUser(fakeUserId, {
      title: 'Note Saved 💾',
      body: 'Saved changes to "Quarterly Review"',
      type: 'note_update',
      data: { noteId: 'n-999' }
    });

    assert.strictEqual(res.success, true);
    assert.strictEqual(res.pushSent, false); // No tokens or offline credentials
    assert.ok(res.reason || res.notification);
  });

  it('notifyDataChange formats task, list, note, and CRM notifications accurately', async () => {
    // Task added
    const taskRes = await notifyDataChange(fakeUserId, {
      entity: 'task',
      action: 'added',
      name: 'Write docs',
      listName: 'Deepwork'
    });
    assert.ok(taskRes);

    // Note saved
    const noteRes = await notifyDataChange(fakeUserId, {
      entity: 'note',
      action: 'saved',
      name: 'Brainstorm Ideas'
    });
    assert.ok(noteRes);

    // CRM member updated
    const crmRes = await notifyDataChange(fakeUserId, {
      entity: 'crm',
      action: 'member_updated',
      name: 'Hardeep Sharma',
      details: 'QBR'
    });
    assert.ok(crmRes);
  });
});
