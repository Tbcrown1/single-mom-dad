// Sends crash details to our own server (never a third party), without personal data.
import { CONFIG } from './config.js';

let sent = 0;
function report(kind, error) {
  if (CONFIG.MODE !== 'live' || sent >= 10) return;
  sent += 1;
  const scrub = (s) => String(s || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\+?\d{10,14}/g, '[number]').slice(0, 1500);
  fetch(`${CONFIG.API_BASE_URL}/client-errors`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
    body: JSON.stringify({ kind, message: scrub(error?.message || error), stack: scrub(error?.stack), page: location.hash.split('?')[0].slice(0, 80) }),
  }).catch(() => {});
}
export function watchErrors() {
  window.addEventListener('error', (e) => report('error', e.error || e.message));
  window.addEventListener('unhandledrejection', (e) => report('rejection', e.reason));
}
