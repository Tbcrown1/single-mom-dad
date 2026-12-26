// Offline banner, and a single "resync" signal when the connection or the app comes back.
import { h, bus } from './utils.js';
import { t } from './i18n.js';

let banner = null;
let lastResync = 0;

export function resync() {
  if (Date.now() - lastResync < 3000) return;
  lastResync = Date.now();
  bus.emit('resync');
}

function paint() {
  const offline = navigator.onLine === false;
  if (offline && !banner) {
    banner = h('div', { class: 'offline-banner', role: 'status' }, t('You are offline. We will catch up when you reconnect.'));
    document.body.append(banner);
  } else if (!offline && banner) {
    banner.remove();
    banner = null;
  }
}

export function watchConnectivity() {
  window.addEventListener('online', () => { paint(); resync(); });
  window.addEventListener('offline', paint);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resync(); });
  bus.on('realtime:reconnected', resync);
  paint();
}
