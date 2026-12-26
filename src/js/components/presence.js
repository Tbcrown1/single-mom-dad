// "Online" in green, otherwise "Last seen ...". Renders nothing when the member hides it.
import { h, timeAgo } from '../utils.js';
import { t } from '../i18n.js';

export function presenceLabel(user) {
  const p = user?.presence;
  if (!p) return null;
  if (p.online) return h('span', { class: 'presence online' }, h('i', { 'aria-hidden': 'true' }), t('Online'));
  if (!p.lastSeen) return null;
  const ago = timeAgo(p.lastSeen);
  return h('span', { class: 'presence' }, `${t('Last seen')} ${ago === 'now' ? 'just now' : /^\d+[mhd]$/.test(ago) ? `${ago} ago` : ago}`);
}
