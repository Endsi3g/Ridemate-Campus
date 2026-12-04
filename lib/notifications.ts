'use client';

const NOTIF_OPT_IN_KEY = 'ridemate_notifications_enabled_v1';

export type BrowserNotificationState =
  | 'granted'
  | 'default'
  | 'denied'
  | 'unsupported';

export function getBrowserNotificationState(): BrowserNotificationState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isIosNonStandaloneSafari(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIOS) return false;
  const standalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return !standalone;
}

export function isLocalNotificationPreferenceOn(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(NOTIF_OPT_IN_KEY);
    if (raw === 'false') return false;
    if (raw === 'true') return getBrowserNotificationState() === 'granted';
    return getBrowserNotificationState() === 'granted';
  } catch {
    return getBrowserNotificationState() === 'granted';
  }
}

export function setLocalNotificationPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NOTIF_OPT_IN_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new Event('ridemate-notif-pref-changed'));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Must be invoked directly inside a click/tap handler on mobile browsers
 * (Android Chrome & iOS 16.4+ installed PWA require user activation).
 */
export async function requestDeviceNotificationPermission(): Promise<BrowserNotificationState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      setLocalNotificationPreference(true);
    }
    window.dispatchEvent(new Event('ridemate-notif-pref-changed'));
    return result;
  } catch {
    return getBrowserNotificationState();
  }
}

export async function dispatchAppNotification(params: {
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted' ||
    !isLocalNotificationPreferenceOn()
  ) {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, {
          body: params.body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: params.tag ?? 'ridemate-cssda',
        });
        return true;
      }
    }
    new Notification(params.title, {
      body: params.body,
      icon: '/pwa-192x192.png',
      tag: params.tag ?? 'ridemate-cssda',
    });
    return true;
  } catch {
    return false;
  }
}
