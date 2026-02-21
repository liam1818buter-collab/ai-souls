/**
 * Notification Service for AI Souls
 * Handles browser push notifications and FCM integration
 * Uses FCM v9+ modular API pattern
 */

// Firebase types
import type { Messaging } from 'firebase/messaging';

// Firebase imports (for client-side usage)
// These are dynamically imported to avoid SSR issues in Next.js
let messaging: Messaging | null = null;
let getTokenFn: ((messaging: Messaging, options?: { vapidKey?: string; serviceWorkerRegistration?: ServiceWorkerRegistration }) => Promise<string>) | null = null; // eslint-disable-line @typescript-eslint/no-explicit-any
let onMessageFn: ((messaging: Messaging, handler: (payload: unknown) => void) => (() => void)) | null = null;
let isFirebaseInitialized = false;

// Notification types
export enum NotificationType {
  QUEST_COMPLETE = 'QUEST_COMPLETE',
  CHARACTER_DEATH = 'CHARACTER_DEATH',
  GUILD_INVITE = 'GUILD_INVITE',
  TRADE_OFFER = 'TRADE_OFFER',
}

// Notification payload structure
export interface NotificationPayload {
  title: string;
  body: string;
  data: {
    type: NotificationType;
    id: string;
    [key: string]: string | number | boolean | undefined;
  };
}

// Store the service worker registration for token refresh
let swRegistration: ServiceWorkerRegistration | null = null;

// Callback registry for foreground message handlers
const messageHandlers: ((payload: NotificationPayload) => void)[] = [];

/**
 * Initialize Firebase Messaging
 * This should be called once when the app loads
 */
export async function initializeMessaging(): Promise<boolean> {
  // Only run in browser
  if (typeof window === 'undefined') {
    return false;
  }

  // Check if browser supports notifications
  if (!('Notification' in window)) {
    console.warn('This browser does not support desktop notifications');
    return false;
  }

  // Check if service workers are supported
  if (!('serviceWorker' in navigator)) {
    console.warn('This browser does not support service workers');
    return false;
  }

  try {
    // Dynamically import Firebase to avoid SSR issues
    const firebase = await import('firebase/app');
    const { getMessaging, getToken, onMessage } = await import('firebase/messaging');

    getTokenFn = getToken;
    onMessageFn = onMessage;

    // Firebase configuration - should be set via environment variables
    const firebaseConfig = {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '',
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
    };

    // Check if we have the required config
    if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
      console.warn('Firebase config not available. Notifications will use basic browser notifications.');
      // We can still use basic browser notifications without FCM
      return true;
    }

    // Initialize Firebase app
    const app = firebase.initializeApp(firebaseConfig);
    messaging = getMessaging(app);
    isFirebaseInitialized = true;

    // Set up foreground message handler
    onMessageFn?.(messaging, (payload: unknown) => {
      console.log('Foreground message received:', payload);

      const notificationPayload: NotificationPayload = {
        title: payload.notification?.title || 'AI Souls',
        body: payload.notification?.body || 'New notification',
        data: {
          type: payload.data?.type || NotificationType.QUEST_COMPLETE,
          id: payload.data?.id || '',
          ...payload.data,
        },
      };

      // Notify all registered handlers
      messageHandlers.forEach((handler) => handler(notificationPayload));

      // Show in-app notification (if no handlers registered, show native)
      if (messageHandlers.length === 0) {
        showLocalNotification(notificationPayload);
      }
    });

    return true;
  } catch (error) {
    console.error('Error initializing Firebase messaging:', error);
    // Fall back to basic notifications
    return true;
  }
}

/**
 * Request notification permission from the user
 * Returns true if permission was granted
 */
export async function requestPermission(): Promise<boolean> {
  if (typeof window === 'undefined') {
    return false;
  }

  if (!('Notification' in window)) {
    console.warn('This browser does not support notifications');
    return false;
  }

  // Check current permission status
  if (Notification.permission === 'granted') {
    // Already have permission, try to get FCM token
    await getFcmToken();
    return true;
  }

  if (Notification.permission === 'denied') {
    console.warn('Notification permission was previously denied');
    return false;
  }

  // Request permission
  try {
    const permission = await Notification.requestPermission();

    if (permission === 'granted') {
      console.log('Notification permission granted');
      // Get FCM token after permission granted
      await getFcmToken();
      return true;
    } else {
      console.warn('Notification permission denied');
      return false;
    }
  } catch (error) {
    console.error('Error requesting notification permission:', error);
    return false;
  }
}

/**
 * Get FCM token for the current device
 * This token should be stored on the server for push notifications
 */
export async function getFcmToken(): Promise<string | null> {
  if (!isFirebaseInitialized || !messaging || !getTokenFn) {
    return null;
  }

  try {
    const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

    const currentToken = await getTokenFn(messaging, {
      vapidKey: vapidKey,
      serviceWorkerRegistration: swRegistration || undefined,
    });

    if (currentToken) {
      console.log('FCM Token obtained');
      // Here you would typically send this token to your server
      // await sendTokenToServer(currentToken);
      return currentToken;
    } else {
      console.warn('No registration token available');
      return null;
    }
  } catch (error) {
    console.error('Error getting FCM token:', error);
    return null;
  }
}

/**
 * Register the service worker for push notifications
 */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    swRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    console.log('Service Worker registered:', swRegistration);

    // Initialize Firebase after service worker is registered
    await initializeMessaging();

    return swRegistration;
  } catch (error) {
    console.error('Service Worker registration failed:', error);
    return null;
  }
}

/**
 * Show a local notification (for foreground or fallback)
 */
export function showLocalNotification(payload: NotificationPayload): void {
  if (typeof window === 'undefined' || Notification.permission !== 'granted') {
    return;
  }

  // Use service worker for notification if available
  if (swRegistration && swRegistration.active) {
    swRegistration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon-192x192.png',
      badge: '/icon-96x96.png',
      tag: payload.data.type,
      data: payload.data,
      requireInteraction: [NotificationType.QUEST_COMPLETE, NotificationType.CHARACTER_DEATH].includes(
        payload.data.type
      ),
    });
  } else {
    // Fallback to standard Notification API
    const notification = new Notification(payload.title, {
      body: payload.body,
      icon: '/icon-192x192.png',
      tag: payload.data.type,
      requireInteraction: [NotificationType.QUEST_COMPLETE, NotificationType.CHARACTER_DEATH].includes(
        payload.data.type
      ),
    });

    notification.onclick = () => {
      window.focus();
      handleNotificationClick(payload);
    };
  }
}

/**
 * Add a handler for foreground messages
 * Returns a function to unsubscribe
 */
export function addMessageHandler(handler: (payload: NotificationPayload) => void): () => void {
  messageHandlers.push(handler);

  // Return unsubscribe function
  return () => {
    const index = messageHandlers.indexOf(handler);
    if (index > -1) {
      messageHandlers.splice(index, 1);
    }
  };
}

/**
 * Handle notification click events
 */
function handleNotificationClick(payload: NotificationPayload): void {
  const { type, id } = payload.data;

  switch (type) {
    case NotificationType.QUEST_COMPLETE:
    case NotificationType.CHARACTER_DEATH:
      window.location.href = '/quest/active';
      break;
    case NotificationType.GUILD_INVITE:
      window.location.href = id ? `/guild/${id}` : '/guild';
      break;
    case NotificationType.TRADE_OFFER:
      window.location.href = '/trade';
      break;
    default:
      break;
  }
}

/**
 * Trigger a quest complete notification
 */
export function notifyQuestComplete(questId: string, questName: string, success: boolean): void {
  const payload: NotificationPayload = {
    title: success ? '🎉 Quest Complete!' : '❌ Quest Failed',
    body: success
      ? `Your quest "${questName}" has been completed successfully!`
      : `Your quest "${questName}" has failed.`,
    data: {
      type: NotificationType.QUEST_COMPLETE,
      id: questId,
      questName,
      success,
    },
  };

  showLocalNotification(payload);
}

/**
 * Trigger a character death notification
 */
export function notifyCharacterDeath(characterId: string, characterName: string): void {
  const payload: NotificationPayload = {
    title: '💀 Character Death',
    body: `Your character "${characterName}" has died on a quest!`,
    data: {
      type: NotificationType.CHARACTER_DEATH,
      id: characterId,
      characterName,
    },
  };

  showLocalNotification(payload);
}

/**
 * Trigger a guild invite notification
 */
export function notifyGuildInvite(guildId: string, guildName: string, inviterName: string): void {
  const payload: NotificationPayload = {
    title: '🏰 Guild Invite',
    body: `${inviterName} has invited you to join "${guildName}"!`,
    data: {
      type: NotificationType.GUILD_INVITE,
      id: guildId,
      guildName,
      inviterName,
    },
  };

  showLocalNotification(payload);
}

/**
 * Trigger a trade offer notification
 */
export function notifyTradeOffer(tradeId: string, offererName: string, itemName: string): void {
  const payload: NotificationPayload = {
    title: '🏪 New Trade Offer',
    body: `${offererName} wants to trade for "${itemName}"!`,
    data: {
      type: NotificationType.TRADE_OFFER,
      id: tradeId,
      offererName,
      itemName,
    },
  };

  showLocalNotification(payload);
}

/**
 * Check if notifications are supported and permitted
 */
export function getNotificationStatus(): {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
} {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { supported: false, permission: 'unsupported' };
  }

  return {
    supported: true,
    permission: Notification.permission,
  };
}

/**
 * Initialize the entire notification system
 * Call this in your app's root component
 */
export async function initNotifications(): Promise<void> {
  // Register service worker first
  await registerServiceWorker();

  // Request permission if not already decided
  const status = getNotificationStatus();
  if (status.supported && status.permission === 'default') {
    // Don't auto-request, let the user trigger this
    console.log('Notification permission not yet requested');
  }
}
