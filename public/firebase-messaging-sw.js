// Firebase Cloud Messaging Service Worker
// This service worker handles background push notifications

importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

// Initialize Firebase with config from main app
// The config will be injected at build time or fetched from the server
const firebaseConfig = {
  apiKey: self.FIREBASE_API_KEY || '',
  authDomain: self.FIREBASE_AUTH_DOMAIN || '',
  projectId: self.FIREBASE_PROJECT_ID || '',
  storageBucket: self.FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: self.FIREBASE_MESSAGING_SENDER_ID || '',
  appId: self.FIREBASE_APP_ID || '',
};

// Only initialize if we have the required config
if (firebaseConfig.apiKey && firebaseConfig.projectId) {
  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  // Handle background messages
  messaging.onBackgroundMessage((payload) => {
    console.log('[firebase-messaging-sw.js] Received background message:', payload);

    const notificationTitle = payload.notification?.title || 'AI Souls';
    const notificationOptions = {
      body: payload.notification?.body || 'New notification',
      icon: '/icon-192x192.png',
      badge: '/icon-96x96.png',
      tag: payload.data?.type || 'default',
      data: payload.data,
      requireInteraction: ['QUEST_COMPLETE', 'CHARACTER_DEATH'].includes(payload.data?.type || ''),
      actions: getNotificationActions(payload.data?.type, payload.data),
    };

    self.registration.showNotification(notificationTitle, notificationOptions);
  });
}

// Helper to determine notification actions based on type
function getNotificationActions(type: string | undefined, data: any): NotificationAction[] {
  switch (type) {
    case 'QUEST_COMPLETE':
      return [
        { action: 'view-quest', title: 'View Results' },
        { action: 'dismiss', title: 'Dismiss' },
      ];
    case 'CHARACTER_DEATH':
      return [
        { action: 'view-character', title: 'View Character' },
        { action: 'dismiss', title: 'Dismiss' },
      ];
    case 'GUILD_INVITE':
      return [
        { action: 'view-guild', title: 'View Guild' },
        { action: 'accept', title: 'Accept' },
      ];
    case 'TRADE_OFFER':
      return [
        { action: 'view-trade', title: 'View Trade' },
        { action: 'accept', title: 'Accept' },
      ];
    default:
      return [{ action: 'dismiss', title: 'Dismiss' }];
  }
}

// Handle notification click events
self.addEventListener('notificationclick', (event) => {
  console.log('[firebase-messaging-sw.js] Notification click:', event);

  const notification = event.notification;
  const action = event.action;
  const data = notification.data || {};

  notification.close();

  let url = '/';

  // Determine URL based on action and notification type
  switch (action) {
    case 'view-quest':
      url = '/quest/active';
      break;
    case 'view-character':
      url = '/estate';
      break;
    case 'view-guild':
      url = data.guildId ? `/guild/${data.guildId}` : '/guild';
      break;
    case 'view-trade':
      url = '/trade';
      break;
    case 'accept':
      // For accept actions, we'll navigate to the relevant page
      // The actual acceptance logic runs in the main app
      if (data.type === 'GUILD_INVITE') {
        url = data.guildId ? `/guild/${data.guildId}` : '/guild';
      } else if (data.type === 'TRADE_OFFER') {
        url = '/trade';
      }
      break;
    default:
      // Default action - navigate based on type
      switch (data.type) {
        case 'QUEST_COMPLETE':
        case 'CHARACTER_DEATH':
          url = '/quest/active';
          break;
        case 'GUILD_INVITE':
          url = data.guildId ? `/guild/${data.guildId}` : '/guild';
          break;
        case 'TRADE_OFFER':
          url = '/trade';
          break;
      }
  }

  // Open or focus the relevant window
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Try to focus an existing window
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.focus();
          // Navigate to the appropriate page
          client.navigate(url);
          return;
        }
      }
      // Otherwise open a new window
      if (clients.openWindow) {
        return clients.openWindow(url);
      }
    })
  );
});

// Handle push events (for browsers that don't support FCM)
self.addEventListener('push', (event) => {
  console.log('[firebase-messaging-sw.js] Push received:', event);

  let data = {};
  try {
    data = event.data?.json() || {};
  } catch (e) {
    data = { notification: { title: 'AI Souls', body: event.data?.text() || 'New notification' } };
  }

  const title = data.notification?.title || 'AI Souls';
  const options = {
    body: data.notification?.body || 'New notification',
    icon: '/icon-192x192.png',
    badge: '/icon-96x96.png',
    tag: data.data?.type || 'default',
    data: data.data || {},
    requireInteraction: ['QUEST_COMPLETE', 'CHARACTER_DEATH'].includes(data.data?.type || ''),
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Handle service worker installation
self.addEventListener('install', (event) => {
  console.log('[firebase-messaging-sw.js] Service worker installed');
  self.skipWaiting();
});

// Handle service worker activation
self.addEventListener('activate', (event) => {
  console.log('[firebase-messaging-sw.js] Service worker activated');
  event.waitUntil(clients.claim());
});
