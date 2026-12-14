// Reusable UI building blocks: toasts, modals/sheets, form fields, OTP input, avatars...
import { h, icon, initials, hashHue, safeUrl } from './utils.js';
import { friendlyError } from './errors.js';

export { friendlyError };

// ---- theme -----------------------------------------------------------------
export function applyTheme(mode) {
  const root = document.documentElement;
  if (mode === 'light' || mode === 'dark') root.dataset.theme = mode;
  else delete root.dataset.theme;
  try { localStorage.setItem('smd_theme', mode); } catch { /* private mode */ }
}

// ---- toasts ----------------------------------------------------------------
export function toast(message, { type = 'info', duration = 4200 } = {}) {
  const root = document.getElementById('toasts');
  const t = h('div', { class: `toast toast-${type}` }, icon(type === 'error' ? 'info' : type === 'success' ? 'check' : 'info', 18), h('span', message));
  while (root.children.length >= 3) root.firstElementChild.remove();
  root.append(t);
  const remove = () => { t.classList.add('leaving'); setTimeout(() => t.remove(), 250); };
  setTimeout(remove, duration);
  t.addEventListener('click', remove);
}

// ---- modal / bottom sheet ---------------------------------------------------
let openCount = 0;
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function openModal({ title, content, variant = 'dialog', dismissible = true, onClose, className = '' }) {
  const root = document.getElementById('modal-root');
  const prevFocus = document.activeElement;
  const titleId = 'm_' + Math.random().toString(36).slice(2, 8);
  const body = h('div', { class: 'modal-body' }, content);
  const closeBtn = dismissible ? h('button', { class: 'btn-icon', type: 'button', 'aria-label': 'Close', onClick: () => close() }, icon('x', 20)) : null;
  const panel = h('div', { class: `modal modal-${variant} ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': title ? titleId : null, tabindex: '-1' },
    title || closeBtn ? h('div', { class: 'modal-head' }, h('h2', { id: titleId }, title || ''), closeBtn) : null,
    body);
  const backdrop = h('div', { class: 'backdrop' }, panel);
  let closed = false;

  function close(result) {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    backdrop.classList.add('leaving');
    setTimeout(() => backdrop.remove(), 200);
    if (--openCount <= 0) { openCount = 0; document.body.classList.remove('no-scroll'); }
    prevFocus?.focus?.({ preventScroll: true });
    onClose?.(result);
  }
  function onKey(e) {
    if (e.key === 'Escape' && dismissible) { e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...panel.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
    if (!f.length) { e.preventDefault(); return; }
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  backdrop.addEventListener('pointerdown', (e) => { if (e.target === backdrop && dismissible) close(); });
  document.addEventListener('keydown', onKey, true);
  root.append(backdrop);
  openCount++;
  document.body.classList.add('no-scroll');
  requestAnimationFrame(() => {
    const first = panel.querySelector('[autofocus], input, textarea, select') || panel.querySelector('.modal-head .btn-icon') || panel;
    first.focus({ preventScroll: true });
  });
  return { close, el: panel, body };
}

export function confirmDialog({ title, message, confirmText = 'Confirm', cancelText = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    let decided = false;
    const done = (v) => { decided = true; m.close(); resolve(v); };
    const m = openModal({
      title,
      onClose: () => { if (!decided) resolve(false); },
      content: [
        h('p', { class: 'muted' }, message),
        h('div', { class: 'row end gap wrap mt' },
          h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => done(false) }, cancelText),
          h('button', { class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, type: 'button', onClick: () => done(true) }, confirmText)),
      ],
    });
  });
}

// ---- buttons ---------------------------------------------------------------
export async function withBusy(btn, fn) {
  if (btn.classList.contains('is-busy')) return;
  btn.classList.add('is-busy');
  btn.disabled = true;
  try { return await fn(); } finally { btn.classList.remove('is-busy'); btn.disabled = false; }
}

export function formAlert() {
  const el = h('div', { class: 'form-alert', role: 'alert', hidden: true });
  return {
    el,
    show(msg) { el.textContent = msg; el.hidden = false; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); },
    hide() { el.hidden = true; el.textContent = ''; },
  };
}

// ---- form fields -------------------------------------------------------------
function wrapField({ id, label, required, hint, control, input }) {
  const err = h('p', { id: id + '_e', class: 'field-error' });
  const el = h('div', { class: 'field' },
    h('label', { for: id }, label, required === false ? h('span', { class: 'optional' }, ' (optional)') : null),
    control, hint ? h('p', { class: 'hint', id: id + '_h' }, hint) : null, err);
  return {
    el, input,
    get value() { return input.value.trim(); },
    setError(m) { err.textContent = m || ''; input.setAttribute('aria-invalid', m ? 'true' : 'false'); el.classList.toggle('has-error', !!m); },
    focus() { input.focus(); },
  };
}

export function field({ label, name, type = 'text', placeholder, autocomplete, inputmode, maxlength, hint, required = true, value = '', prefix, min, max }) {
  const id = `f_${name}_${Math.random().toString(36).slice(2, 6)}`;
  const input = h('input', { id, name, type, class: 'input', placeholder, autocomplete, inputmode, maxlength, min, max, 'aria-describedby': `${id}_e` });
  input.value = value ?? '';
  let control = input;
  if (prefix) control = h('div', { class: 'input-group' }, h('span', { class: 'prefix' }, prefix), input);
  if (type === 'password') {
    const toggle = h('button', { type: 'button', class: 'input-toggle', 'aria-label': 'Show password', onClick: () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      toggle.replaceChildren(icon(show ? 'eyeoff' : 'eye', 18));
    } }, icon('eye', 18));
    control = h('div', { class: 'input-group' }, input, toggle);
  }
  return wrapField({ id, label, required, hint, control, input });
}

export function selectField({ label, name, options, value = '', placeholder, required = true, hint }) {
  const id = `f_${name}_${Math.random().toString(36).slice(2, 6)}`;
  const input = h('select', { id, name, class: 'input select', 'aria-describedby': `${id}_e` },
    placeholder ? h('option', { value: '' }, placeholder) : null,
    options.map((o) => { const v = typeof o === 'string' ? { value: o, label: o } : o; return h('option', { value: v.value }, v.label); }));
  input.value = value ?? '';
  return wrapField({ id, label, required, hint, control: input, input });
}

export function textareaField({ label, name, maxlength = 300, placeholder, value = '', required = false, rows = 4 }) {
  const id = `f_${name}_${Math.random().toString(36).slice(2, 6)}`;
  const count = h('span', { class: 'counter' }, `0/${maxlength}`);
  const input = h('textarea', { id, name, class: 'input textarea', maxlength, placeholder, rows, 'aria-describedby': `${id}_e` });
  input.value = value;
  const upd = () => { count.textContent = `${input.value.length}/${maxlength}`; };
  input.addEventListener('input', upd);
  upd();
  const f = wrapField({ id, label, required, control: h('div', { class: 'ta-wrap' }, input, count), input });
  return f;
}

export function checkbox({ name, label, checked = false }) {
  const id = `c_${name}_${Math.random().toString(36).slice(2, 6)}`;
  const input = h('input', { type: 'checkbox', id, name, checked });
  const err = h('p', { class: 'field-error' });
  const el = h('div', { class: 'check-wrap' }, h('label', { class: 'check', for: id }, input, h('span', { class: 'box' }, icon('check', 14)), h('span', { class: 'check-text' }, label)), err);
  return { el, input, get checked() { return input.checked; }, setError(m) { err.textContent = m || ''; } };
}

/** Pill multi/single select. Returns {el, values}. */
export function chipGroup({ options, selected = [], max = Infinity, multi = true, onChange, label }) {
  const sel = new Set(selected);
  const el = h('div', { class: 'chips', role: 'group', 'aria-label': label });
  const btns = options.map((o) => {
    const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': sel.has(o) ? 'true' : 'false', onClick: () => {
      if (sel.has(o)) sel.delete(o);
      else if (multi) { if (sel.size >= max) { toast(`You can pick up to ${max}.`); return; } sel.add(o); }
      else { sel.clear(); sel.add(o); }
      btns.forEach((x, i) => x.setAttribute('aria-pressed', sel.has(options[i]) ? 'true' : 'false'));
      onChange?.([...sel]);
    } }, o);
    b.classList.toggle('is-selected', sel.has(o));
    return b;
  });
  el.append(...btns);
  return { el, get values() { return [...sel]; } };
}

export function toggle({ checked = false, label, onChange }) {
  const b = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(checked), 'aria-label': label, onClick: () => {
    const v = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(v));
    onChange?.(v);
  } }, h('span', { class: 'knob' }));
  return b;
}

// ---- OTP input ---------------------------------------------------------------
export function otpInput({ length = 6, onComplete }) {
  const cells = Array.from({ length }, (_, i) => h('input', {
    class: 'otp-cell', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '1',
    autocomplete: i === 0 ? 'one-time-code' : 'off', 'aria-label': `Digit ${i + 1} of ${length}`,
  }));
  const err = h('p', { class: 'field-error center', role: 'alert' });
  const el = h('div', null, h('div', { class: 'otp' }, cells), err);
  const value = () => cells.map((c) => c.value).join('');
  const maybeDone = () => { if (value().length === length && /^\d+$/.test(value())) onComplete?.(value()); };
  cells.forEach((c, i) => {
    c.addEventListener('input', () => {
      c.value = c.value.replace(/\D/g, '').slice(-1);
      if (c.value && cells[i + 1]) cells[i + 1].focus();
      maybeDone();
    });
    c.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !c.value && cells[i - 1]) { cells[i - 1].focus(); cells[i - 1].value = ''; }
      if (e.key === 'ArrowLeft' && cells[i - 1]) cells[i - 1].focus();
      if (e.key === 'ArrowRight' && cells[i + 1]) cells[i + 1].focus();
    });
    c.addEventListener('paste', (e) => {
      e.preventDefault();
      const digits = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, length);
      digits.split('').forEach((d, k) => { cells[k].value = d; });
      cells[Math.min(digits.length, length - 1)].focus();
      maybeDone();
    });
    c.addEventListener('focus', () => c.select());
  });
  return {
    el, get value() { return value(); },
    focus: () => cells[0].focus(),
    clear() { cells.forEach((c) => { c.value = ''; }); cells[0].focus(); },
    setError(m) {
      err.textContent = m || '';
      cells.forEach((c) => c.classList.toggle('has-error', !!m));
      if (m) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
    },
  };
}

/** Counts down on a button (e.g. "Resend in 45s"). Returns a stop function. */
export function startCountdown(btn, seconds, label = 'Resend code') {
  let left = seconds;
  btn.disabled = true;
  const tick = () => {
    if (left <= 0) { btn.disabled = false; btn.textContent = label; clearInterval(t); return; }
    btn.textContent = `${label} in ${left}s`;
    left--;
  };
  const t = setInterval(tick, 1000);
  tick();
  return () => clearInterval(t);
}

// ---- avatar / misc -----------------------------------------------------------
export function avatar(user, size = 48) {
  const name = user?.firstName || '';
  const url = safeUrl(user?.photoUrl || '');
  const el = h('span', { class: 'avatar', style: { '--size': `${size}px`, '--hue': hashHue(user?.id || name) }, role: 'img', 'aria-label': name ? `${name}'s avatar` : 'Avatar' });
  if (url) el.append(h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }));
  else el.append(h('span', { class: 'avatar-letter' }, initials(name)));
  return el;
}

export function spinner() {
  return h('div', { class: 'spinner', role: 'status', 'aria-label': 'Loading' });
}

export function emptyState({ iconName = 'heart', title, text, action }) {
  return h('div', { class: 'empty' }, h('div', { class: 'empty-icon' }, icon(iconName, 32)), h('h3', title), text ? h('p', { class: 'muted' }, text) : null, action || null);
}

export function logo({ small = false } = {}) {
  return h('span', { class: `logo ${small ? 'logo-sm' : ''}`, 'aria-label': 'single mom and dad' },
    h('span', { class: 'logo-mark' }, icon('heart', small ? 16 : 20)),
    h('span', { class: 'logo-text' }, 'single mom', h('b', '&'), 'dad'));
}
