// Entry point: routes, boot sequence, global handlers.
import { CONFIG } from './config.js';
import { api } from './api.js';
import { store } from './store.js';
import { route, start } from './router.js';
import { applyTheme, toast } from './ui.js';
import { bus } from './utils.js';
import { signIn, signOut } from './session.js';

try { applyTheme(localStorage.getItem('smd_theme') || 'system'); } catch { applyTheme('system'); }

// Public
route('/', () => import('./pages/welcome.js').then((m) => m.default));
route('/terms', () => import('./pages/legal.js').then((m) => m.termsPage));
route('/privacy', () => import('./pages/legal.js').then((m) => m.privacyPage));
route('/safety', () => import('./pages/legal.js').then((m) => m.safetyPage));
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

bus.on('session-expired', () => { if (store.get('user')) { toast('Your session expired. Please log in again.'); signOut({ silent: true }); } });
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

(async function boot() {
  if (CONFIG.MODE === 'live') await api.csrf().catch(() => {});
  const user = await api.auth.session();
  if (user) signIn(user);
  start();
}());
