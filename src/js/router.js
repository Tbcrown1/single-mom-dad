// Hash router with lazy-loaded pages (each page is its own JS chunk) and guards.
import { store } from './store.js';

const table = [];
const routeStack = [];
let current = null;
let token = 0;
let expectedHash = null;

export function route(pattern, loader, opts = {}) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:([a-z]+)/gi, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  table.push({ re, keys, loader, opts });
}

export function navigate(path, { replace = false } = {}) {
  const target = '#' + path;
  if (location.hash === target) return resolve();

  if (!routeStack.length) {
    routeStack.push(location.hash.slice(1) || '/');
  }

  if (replace) {
    routeStack[routeStack.length - 1] = path;
  } else {
    routeStack.push(path);
  }

  expectedHash = target;
  if (replace) location.replace(target);
  else location.hash = target;
}

/** Called directly by the native Android Back button. */
function handleAppBack() {
  if (routeStack.length <= 1) return false;

  routeStack.pop();
  const previousPath = routeStack[routeStack.length - 1];
  navigate(previousPath, { replace: true });
  return true;
}

/** Only allow same-app paths for ?next= to prevent open redirects. */
export function safeNext(next, fallback = '/discover') {
  return typeof next === 'string' && /^\/[a-z]/i.test(next) && !next.startsWith('//') ? next : fallback;
}

function parse() {
  const raw = location.hash.slice(1) || '/';
  const [p, q = ''] = raw.split('?');
  let path = p;
  try { path = decodeURIComponent(p); } catch { /* keep raw */ }
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(q)) };
}

async function resolve() {
  const my = ++token;
  const { path, query } = parse();
  const user = store.get('user');
  let hit = null;
  const params = {};
  for (const r of table) {
    const m = path.match(r.re);
    if (m) { hit = r; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); break; }
  }
  if (!hit) return navigate(user ? '/discover' : '/', { replace: true });

  const auth = hit.opts.auth || 'any';
  if (auth === 'auth' && !user) return navigate('/login?next=' + encodeURIComponent(path), { replace: true });
  if (auth === 'guest' && user) return navigate(user.onboarded ? '/discover' : '/onboarding', { replace: true });
  if (path === '/' && user) return navigate('/discover', { replace: true });
  if (auth === 'auth' && user && !user.onboarded && path !== '/onboarding') return navigate('/onboarding', { replace: true });

  const root = document.getElementById('app');
  document.body.classList.add('is-loading');
  try {
    const page = await hit.loader();
    const out = await page({ params, query, navigate, user });
    if (my !== token) { out?.cleanup?.(); return; }
    current?.cleanup?.();
    const view = out instanceof Node ? { el: out } : out;
    current = view;
    root.replaceChildren(view.el);
    view.el.classList.add('page-enter');
    window.scrollTo(0, 0);
    const h1 = view.el.querySelector('h1');
    if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
    document.title = (view.title ? view.title + ' · ' : '') + 'single mom&dad';
  } catch (e) {
    console.error(e);
    const { h } = await import('./utils.js');
    root.replaceChildren(h('div', { class: 'center-screen' },
      h('h1', 'We hit a snag'),
      h('p', { class: 'muted' }, 'This page could not load. Check your connection and try again.'),
      h('button', { class: 'btn btn-primary', onClick: () => location.reload() }, 'Reload')));
  } finally {
    document.body.classList.remove('is-loading');
  }
}

function handleHashChange() {
  const changedHash = location.hash || '#/';

  if (expectedHash === changedHash) {
    expectedHash = null;
  } else {
    const changedPath = changedHash.slice(1) || '/';
    if (routeStack.length > 1 && routeStack[routeStack.length - 2] === changedPath) {
      routeStack.pop();
    } else if (routeStack[routeStack.length - 1] !== changedPath) {
      routeStack.push(changedPath);
    }
  }

  resolve();
}

export function start() {
  if (!routeStack.length) {
    routeStack.push(location.hash.slice(1) || '/');
  }

  window.__smdHandleBack = handleAppBack;
  window.addEventListener('hashchange', handleHashChange);
  return resolve();
}
