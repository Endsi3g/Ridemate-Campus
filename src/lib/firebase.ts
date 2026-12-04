'use client';

import { initializeApp, getApps, type FirebaseOptions } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  type Auth,
} from 'firebase/auth';
import fallbackAppletConfig from '../../firebase-applet-config.json';

let cachedAuth: Auth | null = null;
let cachedGoogleProvider: GoogleAuthProvider | null = null;
let cachedAppleProvider: OAuthProvider | null = null;

function resolveFirebaseClientConfig(): FirebaseOptions | null {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim();

  if (apiKey && projectId) {
    return {
      apiKey,
      authDomain: authDomain || `${projectId}.firebaseapp.com`,
      projectId,
      ...(appId ? { appId } : {}),
    };
  }

  if (process.env.NODE_ENV !== 'production' && fallbackAppletConfig?.apiKey) {
    return fallbackAppletConfig;
  }

  return null;
}

export function getClientFirebaseAuth(): Auth | null {
  if (typeof window === 'undefined') return null;
  if (!cachedAuth) {
    const config = resolveFirebaseClientConfig();
    if (!config) return null;
    const app = getApps().length ? getApps()[0] : initializeApp(config);
    cachedAuth = getAuth(app);
  }
  return cachedAuth;
}

export function getGoogleAuthProvider(): GoogleAuthProvider {
  if (!cachedGoogleProvider) {
    cachedGoogleProvider = new GoogleAuthProvider();
    cachedGoogleProvider.setCustomParameters({
      prompt: 'select_account',
    });
  }
  return cachedGoogleProvider;
}

export function getAppleAuthProvider(): OAuthProvider {
  if (!cachedAppleProvider) {
    cachedAppleProvider = new OAuthProvider('apple.com');
    cachedAppleProvider.addScope('email');
    cachedAppleProvider.addScope('name');
  }
  return cachedAppleProvider;
}
