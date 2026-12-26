// Authenticated app frame: sidebar on desktop, bottom tab bar on phones.
import { h, icon, bus } from '../utils.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { logo } from '../ui.js';
import { t } from '../i18n.js';

const TABS = [['discover', 'Discover', 'compass'], ['chats', 'Chats', 'message'], ['profile', 'Profile', 'user'], ['settings', 'Settings', 'sliders']];

export function withShell(content, { active, noNav = false, flush = false, cleanup, title } = {}) {
  const badges = [];
  const link = (k, label, ic) => h('a', { class: 'nav-item', href: `#/${k}`, 'aria-current': active === k ? 'page' : null },
    icon(ic, 22), h('span', t(label)),
    k === 'chats' ? (() => { const b = h('span', { class: 'nav-dot', hidden: true }); badges.push(b); return b; })() : null);

  const paint = () => {
    const n = store.get('unread');
    badges.forEach((b) => { b.hidden = !n; b.textContent = n > 9 ? '9+' : String(n); });
  };
  const refresh = async () => {
    try { const { items } = await api.matches.list(); store.set({ unread: items.reduce((a, m) => a + m.unread, 0) }); } catch { /* offline */ }
  };
  const unsub = store.subscribe(paint);
  const off = bus.on('message:new', refresh);
  const offResync = bus.on('resync', refresh);
  paint();
  refresh();

  const el = h('div', { class: `shell ${noNav ? 'no-nav' : ''} ${flush ? 'flush' : ''}` },
    h('aside', { class: 'sidebar' }, h('a', { href: '#/discover', 'aria-label': 'Home' }, logo()), ...TABS.map((t) => link(...t))),
    h('main', { class: 'main' }, content),
    h('nav', { class: 'bottom-nav', 'aria-label': 'Main' }, ...TABS.map((t) => link(...t))));
  return { el, title, cleanup: () => { unsub(); off(); offResync(); cleanup?.(); } };
}
