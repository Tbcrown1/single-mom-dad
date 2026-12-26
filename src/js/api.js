// API client. One place that knows how to talk to the backend.
//  - live mode: fetch() with an in-memory bearer token + httpOnly refresh cookie + CSRF header
//  - mock mode: routes the same calls to ./mock-backend.js (lazy-loaded, never shipped to live users' execution path)
// The contract each endpoint must satisfy is documented in docs/API.md.
import { CONFIG } from './config.js';
import { ApiError } from './errors.js';
import { bus, sleep } from './utils.js';

export { ApiError };

let accessToken = null;
let csrfToken = '';
let refreshing = null;
let mockMod = null;
const isMock = () => CONFIG.MODE === 'mock';

async function mock() {
  mockMod ||= await import('./mock-backend.js');
  return mockMod;
}

function qs(query) {
  if (!query) return '';
  const e = Object.entries(query).filter(([, v]) => v !== '' && v !== null && v !== undefined);
  return e.length ? '?' + new URLSearchParams(e).toString() : '';
}

async function request(method, path, { body, query, auth = true, timeout = 20000, retried = false } = {}) {
  if (isMock()) return (await mock()).handle(method, path, { body, query });

  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (method !== 'GET') headers['X-CSRF-Token'] = csrfToken;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(CONFIG.API_BASE_URL + path + qs(query), {
      method, headers, credentials: 'include', cache: 'no-store', signal: ctrl.signal,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (e?.name === 'AbortError') throw new ApiError('timeout', 'The request took too long. Please try again.', 408);
    throw new ApiError('network', 'Network problem. Check your connection and try again.', 0);
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401 && auth && !retried) {
    if (await refresh()) return request(method, path, { body, query, auth, timeout, retried: true });
    bus.emit('session-expired');
  }
  const data = res.status === 204 ? {} : await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error;
    throw new ApiError(e?.code || 'error', e?.message || 'Something went wrong. Please try again.', res.status, e?.details);
  }
  return data ?? {};
}

async function refresh() {
  refreshing ||= request('POST', '/auth/refresh', { auth: false, retried: true })
    .then((r) => { accessToken = r.accessToken; return true; })
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

function putFile(url, file, headers, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.timeout = 5 * 60 * 1000;
    Object.entries(headers || {}).forEach(([k, v]) => x.setRequestHeader(k, v));
    x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new ApiError('upload_failed', 'Upload failed. Please try again.', x.status)));
    x.onerror = () => reject(new ApiError('network', 'Network problem during upload. Please try again.'));
    x.ontimeout = () => reject(new ApiError('upload_timeout', 'The upload took too long. Check your connection and try again.', 408));
    x.onabort = () => reject(new ApiError('upload_aborted', 'The upload was cancelled. Please try again.', 0));
    x.send(file);
  });
}

async function fakeProgress(onProgress) {
  for (let i = 1; i <= 5; i++) { await sleep(120); onProgress?.(i / 5); }
}

/** Shared presigned-upload flow: ask API for a URL -> PUT file directly to storage -> tell API it is done. */
async function uploadViaPresign(initPath, completePath, file, meta, onProgress, completeBody = {}) {
  const init = await request('POST', initPath, { body: { mime: file.type, size: file.size, ...meta } });
  const completion = { ...completeBody };
  if (isMock()) {
    await fakeProgress(onProgress);
    if (String(file.type || '').startsWith('video/')) completion.mockBlob = file;
  } else await putFile(init.uploadUrl, file, init.headers, onProgress);
  return request('POST', completePath(init.mediaId), { body: completion });
}

export const api = {
  setAccessToken: (t) => { accessToken = t; },
  csrf: async () => { if (!isMock()) csrfToken = (await request('GET', '/auth/csrf', { auth: false })).csrfToken || ''; },

  auth: {
    register: (b) => request('POST', '/auth/register', { body: b, auth: false }),
    verifyOtp: async (b) => { const r = await request('POST', '/auth/otp/verify', { body: b, auth: false }); accessToken = r.accessToken; return r; },
    resendOtp: (challengeId) => request('POST', '/auth/otp/resend', { body: { challengeId }, auth: false }),
    login: async (b) => { const r = await request('POST', '/auth/login', { body: b, auth: false }); if (r.accessToken) accessToken = r.accessToken; return r; },
    session: async () => {
      try { const r = await request('POST', '/auth/refresh', { auth: false, retried: true }); accessToken = r.accessToken; return r.user; } catch { return null; }
    },
    forgotPassword: (identifier) => request('POST', '/auth/password/forgot', { body: { identifier }, auth: false }),
    resetPassword: (b) => request('POST', '/auth/password/reset', { body: b, auth: false }),
    recoverIdentifier: (b) => request('POST', '/auth/recover', { body: b, auth: false }),
    logout: async () => { try { await request('POST', '/auth/logout'); } finally { accessToken = null; } },
    logoutAll: async () => { await request('POST', '/auth/logout-all'); accessToken = null; },
    changePassword: (b) => request('POST', '/me/password', { body: b }),
    deleteAccount: (b) => request('DELETE', '/me', { body: b }),
  },

  me: {
    get: () => request('GET', '/me'),
    update: (patch) => request('PATCH', '/me', { body: patch }),
    updateSettings: (patch) => request('PATCH', '/me/settings', { body: patch }),
    media: {
      list: () => request('GET', '/me/media'),
      remove: (id) => request('DELETE', `/me/media/${encodeURIComponent(id)}`),
      upload: (file, meta, onProgress) => uploadViaPresign('/me/media/uploads', (id) => `/me/media/${encodeURIComponent(id)}/complete`, file, meta, onProgress,
        isMock() ? { previewUrl: meta.previewUrl, blurUrl: meta.blurUrl, posterUrl: meta.posterUrl } : {}),
    },
  },

  discover: {
    list: (query) => request('GET', '/discover', { query }),
    daily: () => request('GET', '/discover/daily'),
    likes: () => request('GET', '/likes'),
  },
  swipe: (userId, action) => request('POST', '/swipes', { body: { userId, action } }),
  undoPass: () => request('POST', '/swipes/undo'),
  account: {
    exportData: () => request('GET', '/me/export'),
    sessions: () => request('GET', '/me/sessions'),
    revokeSession: (id) => request('DELETE', `/me/sessions/${encodeURIComponent(id)}`),
  },
  stories: () => request('GET', '/stories'),
  push: {
    key: () => request('GET', '/push/key'),
    register: (b) => request('POST', '/push/register', { body: b }),
  },

  matches: {
    list: () => request('GET', '/matches'),
    messages: (id, before) => request('GET', `/matches/${encodeURIComponent(id)}/messages`, { query: before ? { before } : undefined }),
    sendText: (id, text, clientId) => request('POST', `/matches/${encodeURIComponent(id)}/messages`, { body: { type: 'text', text, clientId } }),
    sendVoice: async (id, blob, durationSec, previewUrl) => {
      const file = blob;
      const init = await request('POST', `/matches/${encodeURIComponent(id)}/voice-uploads`, { body: { mime: file.type, size: file.size, durationSec } });
      if (isMock()) await fakeProgress();
      else await putFile(init.uploadUrl, file, init.headers);
      const body = { type: 'voice', mediaId: init.mediaId, durationSec };
      if (isMock()) body.mockBlob = blob;
      return request('POST', `/matches/${encodeURIComponent(id)}/messages`, { body });
    },
    markRead: (id) => request('POST', `/matches/${encodeURIComponent(id)}/read`),
    unmatch: (id) => request('DELETE', `/matches/${encodeURIComponent(id)}`),
  },

  calls: {
    create: (matchId, type) => request('POST', `/matches/${encodeURIComponent(matchId)}/calls`, { body: { type } }),
    end: (callId, reason) => request('POST', `/calls/${encodeURIComponent(callId)}/end`, { body: { reason } }).catch(() => {}),
  },

  safety: {
    report: (b) => request('POST', '/reports', { body: b }),
    block: (userId) => request('POST', '/blocks', { body: { userId } }),
    unblock: (userId) => request('DELETE', `/blocks/${encodeURIComponent(userId)}`),
    blocks: () => request('GET', '/blocks'),
    myReports: () => request('GET', '/me/reports'),
  },

  realtime: { ticket: () => request('POST', '/realtime/ticket') },
};
