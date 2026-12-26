// Installable web app: registers the service worker. The Android app does not need one.
import { Capacitor } from '@capacitor/core';

export function setupPwa() {
  if (Capacitor.isNativePlatform() || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
