// Dependency-free helpers. Nothing in this app uses innerHTML: every piece of
// user-supplied text is inserted as a text node, which makes XSS structurally hard.

const SAFE_URL = /^(https?:|blob:|data:image\/(png|jpe?g|webp|gif);base64,|mailto:|#|\.{0,2}\/)/i;
export function safeUrl(u) {
  return typeof u === 'string' && SAFE_URL.test(u.trim()) ? u.trim() : '';
}

const BOOL_ATTRS = new Set(['disabled', 'checked', 'selected', 'required', 'readonly', 'multiple', 'hidden', 'autofocus', 'controls', 'muted', 'playsinline', 'loop', 'novalidate']);
const URL_ATTRS = new Set(['href', 'src', 'poster', 'action']);

/** Hyperscript: h('div', {class:'x', onClick: fn}, 'text', childEl) */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [p, val] of Object.entries(v)) el.style.setProperty(p, String(val));
    } else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') el.value = v;
    else if (URL_ATTRS.has(k)) {
      const s = safeUrl(v);
      if (s) el.setAttribute(k, s);
    } else if (BOOL_ATTRS.has(k.toLowerCase())) {
      el.setAttribute(k, '');
      if (k === 'muted') el.muted = true;
    } else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);

// ---- icons (inline SVG, stroke = currentColor) ---------------------------
const ICONS = {
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z',
  x: 'M18 6 6 18M6 6l12 12',
  message: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  sliders: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  mic: 'M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.2a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z',
  hangup: 'M10.7 13.3a16 16 0 0 0 2.6 2l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9M23 1 1 23',
  video: 'M23 7l-7 5 7 5V7zM3 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
  videooff: 'M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.7 0H14a2 2 0 0 1 2 2v3.3l1 1L23 7v10M1 1l22 22',
  micoff: 'M1 1l22 22M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V4a3 3 0 0 0-5.9-.6M19 10v2a7 7 0 0 1-.1 1.2M5 10v2a7 7 0 0 0 11.7 5.2M12 19v4M8 23h8',
  image: 'M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM8.500 10a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM21 15l-5-5L5 21',
  trash: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
  plus: 'M12 5v14M5 12h14',
  check: 'M20 6 9 17l-5-5',
  back: 'M15 18l-6-6 6-6',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeoff: 'M17.900 17.900A10.900 10.900 0 0 1 12 20C5 20 1 12 1 12a18.500 18.500 0 0 1 5.100-5.900M9.900 4.200A9.100 9.100 0 0 1 12 4c7 0 11 8 11 8a18.500 18.500 0 0 1-2.200 3.200M1 1l22 22',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z',
  play: 'M5 3l14 9-14 9V3z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  compass: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM16.200 7.800l-2.100 6.300-6.300 2.100 2.100-6.300 6.300-2.100z',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
  verified: 'M22 11.100V12a10 10 0 1 1-5.900-9.100M22 4 12 14l-3-3',
  pin: 'M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  moon: 'M21 12.800A9 9 0 1 1 11.200 3 7 7 0 0 0 21 12.800z',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  more: 'M12 12h.01M19 12h.01M5 12h.01',
  edit: 'M12 20h9M16.500 3.500a2.100 2.100 0 0 1 3 3L7 19l-4 1 1-4z',
  chevron: 'M9 18l6-6-6-6',
};

const NS = 'http://www.w3.org/2000/svg';
export function icon(name, size = 20, cls = '') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('focusable', 'false');
  if (cls) s.setAttribute('class', cls);
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICONS[name] || ICONS.info);
  s.append(p);
  return s;
}

// ---- tiny event bus -------------------------------------------------------
const listeners = new Map();
export const bus = {
  on(evt, fn) {
    if (!listeners.has(evt)) listeners.set(evt, new Set());
    listeners.get(evt).add(fn);
    return () => listeners.get(evt)?.delete(fn);
  },
  emit(evt, data) {
    listeners.get(evt)?.forEach((fn) => {
      try { fn(data); } catch (e) { console.error(e); }
    });
  },
};

// ---- misc -----------------------------------------------------------------
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
export function debounce(fn, ms = 250) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
export function fmtTime(sec) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export function timeAgo(iso) {
  const d = new Date(iso).getTime();
  if (!d) return '';
  const s = Math.floor((Date.now() - d) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  return new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
}
export function clockTime(iso) {
  return new Date(iso).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' });
}
export const initials = (name = '') => name.trim().slice(0, 1).toUpperCase() || '?';
export function hashHue(str = '') {
  let x = 0;
  for (let i = 0; i < str.length; i++) x = (x * 31 + str.charCodeAt(i)) >>> 0;
  return x % 360;
}
/** Strip control characters and collapse whitespace. */
export function cleanText(s, max = 1000) {
  return String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

// ---- validators -------------------------------------------------------------
/** Accepts 0706..., 706..., 234706..., +234706...; returns +234XXXXXXXXXX or null. */
export function normalizeNgPhone(input) {
  const d = String(input ?? '').replace(/[\s\-().]/g, '');
  const m = d.match(/^(?:\+?234|0)?([789][01]\d{8})$/);
  return m ? `+234${m[1]}` : null;
}
export const formatNgPhone = (e164) => (e164 ? e164.replace(/^\+234(\d{3})(\d{3})(\d{4})$/, '+234 $1 $2 $3') : '');
export const normalizeEmail = (e) => String(e ?? '').trim().toLowerCase();
export const isValidEmail = (e) => e.length <= 254 && /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(e);
export const isValidName = (n) => /^[\p{L}][\p{L}\s'.-]{0,58}[\p{L}.]$/u.test(String(n).trim());
export function ageFromDob(dob) {
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return -1;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}
export function dobBound(years) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  return d.toISOString().slice(0, 10);
}

const COMMON_PW = new Set(['password', 'password1', 'password123', '1234567890', '12345678910', 'qwertyuiop', 'iloveyou123', 'welcome123', 'nigeria123', 'abc1234567']);
export function passwordRules(pw = '') {
  return [
    { ok: pw.length >= 10, text: 'At least 10 characters' },
    { ok: /[A-Za-z]/.test(pw), text: 'Contains a letter' },
    { ok: /\d/.test(pw), text: 'Contains a number' },
  ];
}
export function passwordIssues(pw = '', ctx = {}) {
  const issues = passwordRules(pw).filter((r) => !r.ok).map((r) => r.text);
  if (pw.length > 128) issues.push('At most 128 characters');
  if (COMMON_PW.has(pw.toLowerCase())) issues.push('Too common, choose something less guessable');
  const local = (ctx.email || '').split('@')[0];
  if (local && local.length >= 4 && pw.toLowerCase().includes(local)) issues.push('Must not contain your email name');
  return issues;
}
export function passwordScore(pw = '') {
  let s = 0;
  if (pw.length >= 10) s++;
  if (pw.length >= 14) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return pw.length ? Math.max(1, s) : 0; // 0..4
}

export function maskEmail(e = '') {
  const [l, d] = e.split('@');
  return d ? `${l.slice(0, 2)}${'*'.repeat(Math.max(2, l.length - 2))}@${d}` : '';
}
export function maskPhone(p = '') {
  return p.length > 7 ? `${p.slice(0, 7)} *** ${p.slice(-4)}` : '';
}

/** Placeholder for captcha provider integration (see docs/SECURITY.md). */
export async function getCaptchaToken() {
  return '';
}
