import { api } from './api.js';
import { store } from './store.js';
import { navigate } from './router.js';
import * as realtime from './realtime.js';

export function signIn(user) {
  store.set({ user, pending: null });
  realtime.connect();
}

export async function signOut({ silent = false } = {}) {
  try { if (!silent) await api.auth.logout(); } catch { /* ignore, we still clear locally */ }
  api.setAccessToken(null);
  realtime.disconnect();
  store.set({ user: null, pending: null, unread: 0 });
  navigate('/login', { replace: true });
}

export async function refreshUser() {
  const { user } = await api.me.get();
  store.set({ user });
  return user;
}
