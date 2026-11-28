import EventEmitter from 'events';

/**
 * Asynchronous In-Memory Notification Queue
 * - Manages sequential / concurrency-controlled dispatch (default 2 workers).
 * - Debounces rapid repeated dispatches to eliminate duplicate push bursts.
 * - Non-blocking for HTTP endpoints: offloads MongoDB token lookups and Firebase pushes.
 * - Includes automatic retry with delay for transient network hiccups.
 */
class NotificationQueue extends EventEmitter {
  constructor(concurrency = 2) {
    super();
    this.concurrency = concurrency;
    this.running = 0;
    this.queue = [];
    this.processedCount = 0;
    this.failedCount = 0;
    this.pendingKeySet = new Set();
  }

  generateKey(userId, title, body, data = {}) {
    const sid = data?.sid || data?.entity || '';
    const action = data?.action || '';
    return `${userId}:${title}:${body}:${sid}:${action}`;
  }

  enqueue(task) {
    const { userId, title, body, type = 'system_update', data = {}, maxRetries = 2 } = task;
    if (!userId || !title || !body) {
      return Promise.resolve({ success: false, reason: 'Invalid notification parameters' });
    }

    // Never notify a user for their own actions
    if (data?.actorId && String(data.actorId) === String(userId)) {
      return Promise.resolve({ success: true, skipped: true, reason: 'Self-action' });
    }

    const key = this.generateKey(userId, title, body, data);

    // If an identical task is already waiting in queue, collapse it
    if (this.pendingKeySet.has(key)) {
      return Promise.resolve({ success: true, queued: true, deduplicated: true });
    }

    this.pendingKeySet.add(key);

    return new Promise((resolve) => {
      const item = {
        id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        key,
        userId,
        title,
        body,
        type,
        data,
        maxRetries,
        attempts: 0,
        createdAt: Date.now(),
        resolve
      };

      this.queue.push(item);
      this.emit('enqueued', item);
      this._processNext();
    });
  }

  async _processNext() {
    if (this.running >= this.concurrency || this.queue.length === 0) {
      if (this.running === 0 && this.queue.length === 0) {
        this.emit('drain');
      }
      return;
    }

    const item = this.queue.shift();
    this.pendingKeySet.delete(item.key);
    this.running++;

    try {
      item.attempts++;
      const { processDirectNotification } = await import('./firebaseService.js');
      const result = await processDirectNotification(item.userId, {
        title: item.title,
        body: item.body,
        type: item.type,
        data: item.data
      });
      this.processedCount++;
      item.resolve(result);
      this.emit('completed', { id: item.id, result });
    } catch (err) {
      if (item.attempts <= item.maxRetries) {
        console.warn(`[NotificationQueue] Job ${item.id} failed attempt ${item.attempts}. Retrying in 800ms...`, err.message);
        setTimeout(() => {
          this.queue.unshift(item);
          this._processNext();
        }, 800);
      } else {
        this.failedCount++;
        console.error(`[NotificationQueue] Job ${item.id} failed after ${item.attempts} attempts:`, err.message);
        item.resolve({ success: false, error: err.message });
        this.emit('failed', { id: item.id, error: err });
      }
    } finally {
      this.running--;
      setTimeout(() => this._processNext(), 25);
    }
  }

  async drain() {
    if (this.running === 0 && this.queue.length === 0) return;
    return new Promise((resolve) => this.once('drain', resolve));
  }

  getStats() {
    return {
      queued: this.queue.length,
      running: this.running,
      processed: this.processedCount,
      failed: this.failedCount
    };
  }
}

export const notificationQueue = new NotificationQueue(2);

export const enqueueNotification = (userId, payload, options = {}) => {
  return notificationQueue.enqueue({ userId, ...payload, ...options });
};
