// Minimal in-memory state. Nothing sensitive (tokens, passwords) is ever persisted to
// localStorage: the access token lives in memory only; the refresh token is an
// httpOnly cookie set by your backend.
const state = { user: null, pending: null, unread: 0 };
const subs = new Set();

export const store = {
  get: (k) => state[k],
  set(patch) {
    Object.assign(state, patch);
    subs.forEach((fn) => fn(state));
  },
  subscribe(fn) {
    subs.add(fn);
    return () => subs.delete(fn);
  },
};
