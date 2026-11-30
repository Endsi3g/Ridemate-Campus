'use client';

import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  type Auth,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

let cachedAuth: Auth | null = null;
let cachedGoogleProvider: GoogleAuthProvider | null = null;
let cachedAppleProvider: OAuthProvider | null = null;

export function getClientFirebaseAuth(): Auth | null {
  if (typeof window === 'undefined') return null;
  if (!cachedAuth) {
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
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
