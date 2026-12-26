// Push notifications. Off until Firebase (Android) or web push keys (browser) are configured.
import { Capacitor } from '@capacitor/core';
import { CONFIG } from './config.js';
import { api } from './api.js';
import { bus } from './utils.js';
import { navigate } from './router.js';
import { store } from './store.js';

const enabled = () => CONFIG.MODE === 'live' && CONFIG.PUSH_ENABLED;
let listening = false;

async function registerNative() {
  const { PushNotifications } = await import('@capacitor/push-notifications');
  if ((await PushNotifications.requestPermissions()).receive !== 'granted') return;
  if (!listening) {
    listening = true;
    await PushNotifications.addListener('registration', ({ value }) => api.push.register({ kind: 'fcm', token: value }).catch(() => {}));
    await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      const path = notification?.data?.path;
      if (/^\/[a-z][\w/-]*$/i.test(path || '')) navigate(path);
    });
  }
  await PushNotifications.register();
}

async function registerWeb() {
  if (!('PushManager' in window) || !('serviceWorker' in navigator)) return;
  const { publicKey } = await api.push.key();
  if (!publicKey || (await Notification.requestPermission()) !== 'granted') return;
  const raw = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/'));
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
  await api.push.register({ kind: 'webpush', subscription: sub.toJSON() });
}

/** Ask once someone is signed in and has finished setting up. */
export function setupPush() {
  if (!enabled()) return;
  let asked = false;
  const maybe = () => {
    if (asked || !store.get('user')?.onboarded) return;
    asked = true;
    (Capacitor.isNativePlatform() ? registerNative() : registerWeb()).catch(() => {});
  };
  store.subscribe(maybe);
  bus.on('resync', maybe);
  maybe();
}
