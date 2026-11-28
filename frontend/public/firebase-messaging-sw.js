/* eslint-disable no-undef */
// Firebase Cloud Messaging Service Worker for background push updates
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

let messagingInitialized = false;

const DEFAULT_CONFIG = {
  apiKey: 'AIzaSyBNoj9zU9qLkPrf6y4K2K_Mss9K6lXoluM',
  authDomain: 'mydeepwork.firebaseapp.com',
  projectId: 'mydeepwork',
  storageBucket: 'mydeepwork.firebasestorage.app',
  messagingSenderId: '579032680463',
  appId: '1:579032680463:web:57ad7f30a915dd27ca7b7a'
};

function initFirebase(config) {
  const conf = config || DEFAULT_CONFIG;
  if (messagingInitialized || !conf || !conf.apiKey) return;
  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(conf);
    }
    const messaging = firebase.messaging();

    messaging.onBackgroundMessage((payload) => {
      const title = payload.notification?.title || payload.data?.title || 'MyDeepwork Update 🔄';
      const body = payload.notification?.body || payload.data?.body || 'Your data has been updated.';
      const icon = payload.notification?.icon || '/favicon.png';
      const tag = payload.data?.type || 'mydeepwork_update';

      const options = {
        body,
        icon,
        badge: '/favicon.png',
        tag,
        renotify: true,
        data: payload.data || {}
      };

      return self.registration.showNotification(title, options);
    });

    messagingInitialized = true;
  } catch (err) {
    console.warn('[SW] Firebase messaging init:', err);
  }
}

// Immediately attempt initialization with default config
initFirebase(DEFAULT_CONFIG);

// Listen for Firebase config dispatched from the main application thread
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'FIREBASE_CONFIG') {
    initFirebase(event.data.config);
  }
});

// Fallback native push event listener
self.addEventListener('push', (event) => {
  if (!event.data) return;
  try {
    const payload = event.data.json();
    const title = payload.notification?.title || payload.data?.title || 'MyDeepwork Update 🔄';
    const body = payload.notification?.body || payload.data?.body || 'Your workspace records have been updated.';
    const icon = payload.notification?.icon || '/favicon.png';
    const options = {
      body,
      icon,
      badge: '/favicon.png',
      tag: payload.data?.type || 'mydeepwork_update',
      renotify: true,
      data: payload.data || {}
    };
    event.waitUntil(self.registration.showNotification(title, options));
  } catch {
    try {
      const text = event.data.text();
      event.waitUntil(self.registration.showNotification('MyDeepwork Update 🔄', { body: text, icon: '/favicon.png' }));
    } catch {}
  }
});

// Handle notification click to focus or open app window
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
