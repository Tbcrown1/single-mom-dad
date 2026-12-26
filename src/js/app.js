// Entry point: routes, boot sequence, global handlers.
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { CONFIG } from './config.js';
import { api } from './api.js';
import { store } from './store.js';
import { route, start } from './router.js';
import { applyTheme, toast } from './ui.js';
import { bus, h, icon } from './utils.js';
import { signIn, signOut } from './session.js';
import { watchConnectivity } from './connectivity.js';
import { language, setLanguage } from './i18n.js';
import { setupPwa } from './pwa.js';
import { setupPush } from './push.js';
import { watchErrors } from './errors-report.js';
import { authenticateBiometric, isBiometricLockEnabled } from './biometrics.js';

let biometricOverlay = null;
let biometricBusy = false;
let backgrounded = false;

function showBiometricLock() {
  if (biometricOverlay || !store.get('user') || !isBiometricLockEnabled()) return;

  const unlock = h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'button', onClick: async () => {
    if (biometricBusy) return;
    biometricBusy = true;
    unlock.disabled = true;
    try {
      await authenticateBiometric();
      biometricOverlay?.remove();
      biometricOverlay = null;
    } catch {
      toast('Biometric verification was not completed. Try again or log in with your password.', { type: 'error' });
    } finally {
      biometricBusy = false;
      unlock.disabled = false;
    }
  } }, icon('lock', 20), 'Unlock with biometrics');

  const logout = h('button', { class: 'btn btn-outline btn-block', type: 'button', onClick: async () => {
    biometricOverlay?.remove();
    biometricOverlay = null;
    await signOut();
  } }, 'Log out and use password');

  biometricOverlay = h('div', {
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'biometric-lock-title',
    style: {
      position: 'fixed', inset: '0', zIndex: '1200', display: 'grid', 'place-items': 'center',
      padding: 'max(24px, env(safe-area-inset-top)) 24px max(24px, env(safe-area-inset-bottom))',
      background: 'var(--bg)', color: 'var(--text)', 'text-align': 'center',
    },
  }, h('div', { style: { width: 'min(380px, 100%)' } },
    h('div', { style: { 'font-size': '48px', color: 'var(--primary)', 'margin-bottom': '18px' } }, icon('lock', 48)),
    h('h1', { id: 'biometric-lock-title' }, 'App locked'),
    h('p', { class: 'muted' }, 'Confirm your identity to return to your Single Mom & Dad session.'),
    unlock,
    h('p', { class: 'small muted', style: { 'margin-top': '14px' } }, 'If biometrics are unavailable, log out and sign in with your account password.'),
    logout));
  document.body.append(biometricOverlay);
  unlock.focus({ preventScroll: true });
}

try { applyTheme(localStorage.getItem('smd_theme') || 'system'); } catch { applyTheme('system'); }

// Public
route('/', () => import('./pages/welcome.js').then((m) => m.default));
route('/terms', () => import('./pages/legal.js').then((m) => m.termsPage));
route('/privacy', () => import('./pages/legal.js').then((m) => m.privacyPage));
route('/safety', () => import('./pages/legal.js').then((m) => m.safetyPage));
route('/guidelines', () => import('./pages/legal.js').then((m) => m.guidelinesPage));
route('/child-safety', () => import('./pages/legal.js').then((m) => m.childSafetyPage));
// Guests only
route('/login', () => import('./pages/auth.js').then((m) => m.loginPage), { auth: 'guest' });
route('/register', () => import('./pages/auth.js').then((m) => m.registerPage), { auth: 'guest' });
route('/forgot', () => import('./pages/auth.js').then((m) => m.forgotPage), { auth: 'guest' });
route('/reset', () => import('./pages/auth.js').then((m) => m.resetPage), { auth: 'guest' });
route('/recover', () => import('./pages/auth.js').then((m) => m.recoverPage), { auth: 'guest' });
route('/otp', () => import('./pages/auth.js').then((m) => m.otpPage), { auth: 'guest' });
// Signed in
route('/onboarding', () => import('./pages/onboarding.js').then((m) => m.default), { auth: 'auth' });
route('/discover', () => import('./pages/discover.js').then((m) => m.default), { auth: 'auth' });
route('/chats', () => import('./pages/chats.js').then((m) => m.chatsPage), { auth: 'auth' });
route('/chats/:id', () => import('./pages/chats.js').then((m) => m.threadPage), { auth: 'auth' });
route('/profile', () => import('./pages/profile.js').then((m) => m.default), { auth: 'auth' });
route('/settings', () => import('./pages/settings.js').then((m) => m.default), { auth: 'auth' });
route('/date-plan', () => import('./pages/date-plan.js').then((m) => m.default), { auth: 'auth' });
route('/stories', () => import('./pages/stories.js').then((m) => m.default), { auth: 'auth' });

bus.on('session-expired', () => {
  if (store.get('user')) {
    biometricOverlay?.remove();
    biometricOverlay = null;
    toast('Your session expired. Please log in again.');
    signOut({ silent: true });
  }
});
function notificationsEnabled(kind) {
  return store.get('user')?.settings?.notifications?.[kind] !== false;
}

bus.on('call:incoming', async (d) => {
  if (!notificationsEnabled('calls')) { await api.calls.end(d.callId, 'notifications_disabled'); return; }
  (await import('./components/call.js')).handleIncoming(d);
});
bus.on('match:new', (d) => {
  if (notificationsEnabled('matches')) toast(`It's a match with ${d?.user?.firstName || 'someone'}!`, { type: 'success' });
});
bus.on('message:new', async ({ matchId }) => {
  if (!notificationsEnabled('messages')) return;
  const current = window.location.hash.replace(/^#/, '');
  if (current === `/chats/${matchId}`) return;
  let name = 'your match';
  try {
    const { items } = await api.matches.list();
    name = items.find((item) => item.id === matchId)?.user?.firstName || name;
  } catch { /* Keep the notification useful while offline. */ }
  toast(`New message from ${name}.`);
});

window.addEventListener('unhandledrejection', (e) => { console.error(e.reason); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (store.get('user') && isBiometricLockEnabled()) backgrounded = true;
    return;
  }
  if (backgrounded) {
    backgrounded = false;
    showBiometricLock();
  }
});

// Hands over from the native splash to the animated one, and keeps it up until the animation has played.
async function showBrandSplash() {
  if (Capacitor.isNativePlatform()) await SplashScreen.hide().catch(() => {});
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  await new Promise((done) => setTimeout(done, reduced ? 1500 : 4000));
}

watchErrors();
watchConnectivity();
if (language() !== 'en') setLanguage(language());
setupPwa();

(async function boot() {
  const splashShown = showBrandSplash();
  if (CONFIG.MODE === 'live') await api.csrf().catch(() => {});
  // A failed session check must not leave the app stuck on the splash.
  const user = await api.auth.session().catch((e) => { console.error(e); return null; });
  await splashShown;
  if (user) signIn(user);
  start();
  setupPush();
  if (user && isBiometricLockEnabled()) showBiometricLock();
}());
