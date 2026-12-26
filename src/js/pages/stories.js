// Success stories: only real ones that members agreed to share. None are ever made up.
import { h } from '../utils.js';
import { api } from '../api.js';
import { CONFIG } from '../config.js';
import { emptyState, friendlyError } from '../ui.js';
import { withShell } from '../components/shell.js';

export default function storiesPage() {
  const list = h('div', null, h('p', { class: 'muted' }, 'Loading…'));
  const share = h('a', { class: 'btn btn-primary', href: `mailto:${CONFIG.SUPPORT_EMAIL}?subject=${encodeURIComponent('Our success story')}` }, 'Share your story');
  api.stories().then(({ items }) => list.replaceChildren(...(items.length
    ? items.map((s) => h('div', { class: 'card' }, h('h2', s.title), h('p', s.body)))
    : [emptyState({ iconName: 'heart', title: 'No stories yet', text: 'When a couple wants to share theirs, it will appear here. Names and photos are only used with permission.', action: share })])))
    .catch((e) => list.replaceChildren(h('p', { class: 'muted' }, friendlyError(e))));
  return withShell(h('div', null, h('div', { class: 'page-head' }, h('h1', 'Success stories')), list), { active: 'settings', title: 'Success stories' });
}
