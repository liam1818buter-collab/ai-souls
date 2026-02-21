// Type declarations for Firebase v10+ modules
// Firebase v10 uses a modular API that TypeScript needs help resolving

declare module 'firebase/app' {
  export interface FirebaseApp {
    name: string;
    options: FirebaseOptions;
  }

  export interface FirebaseOptions {
    apiKey?: string;
    authDomain?: string;
    databaseURL?: string;
    projectId?: string;
    storageBucket?: string;
    messagingSenderId?: string;
    appId?: string;
    measurementId?: string;
  }

  export function initializeApp(options: FirebaseOptions, name?: string): FirebaseApp;
  export function getApp(name?: string): FirebaseApp;
  export function getApps(): FirebaseApp[];
}

declare module 'firebase/messaging' {
  import { FirebaseApp } from 'firebase/app';

  export interface Messaging {
    app: FirebaseApp;
  }

  export interface MessagePayload {
    notification?: {
      title?: string;
      body?: string;
      image?: string;
    };
    data?: { [key: string]: string };
    from: string;
    messageId: string;
    collapseKey: string;
  }

  export interface GetTokenOptions {
    vapidKey?: string;
    serviceWorkerRegistration?: ServiceWorkerRegistration;
  }

  export function getMessaging(app?: FirebaseApp): Messaging;
  export function getToken(messaging: Messaging, options?: GetTokenOptions): Promise<string>;
  export function onMessage(messaging: Messaging, handler: (payload: MessagePayload) => void): () => void;
  export function deleteToken(messaging: Messaging): Promise<boolean>;
}
