// Profile detail sheet + report / block flows (used from Discover and Chat).
import { h, icon, timeAgo } from '../utils.js';
import { ROLE_LABEL } from '../data.js';
import { api } from '../api.js';
import { openModal, confirmDialog, selectField, textareaField, toast, withBusy, friendlyError } from '../ui.js';
import { hashHue, initials } from '../utils.js';
import { presenceLabel } from './presence.js';
import { dataSaver } from '../prefs.js';

const REASONS = ['Fake profile or scam', 'Asking for money or gifts', 'Not a single parent or not in Nigeria', 'Harassment or abuse', 'Inappropriate photo or video', 'Looks under 18', 'Other'];

export function openReport(user, { onDone } = {}) {
  const reason = selectField({ label: 'What is the problem?', name: 'reason', options: REASONS, placeholder: 'Choose a reason' });
  const details = textareaField({ label: 'Details', name: 'details', maxlength: 500, rows: 3, placeholder: 'Anything that helps our safety team.', required: false });
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Send report');
  const m = openModal({ title: `Report ${user.firstName}`, content: h('form', { novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    if (!reason.value) { reason.setError('Choose a reason.'); return; }
    withBusy(btn, async () => {
      try { await api.safety.report({ userId: user.id, reason: reason.value, details: details.value }); m.close(); toast('Thank you. Our team will review this.', { type: 'success' }); onDone?.(); }
      catch (err) { toast(friendlyError(err), { type: 'error' }); }
    });
  } }, h('p', { class: 'muted' }, 'Reports are private. The person is not told.'), reason.el, details.el, btn) });
}

export async function blockUser(user, { onDone } = {}) {
  const ok = await confirmDialog({ title: `Block ${user.firstName}?`, message: 'You will no longer see each other or be able to message. You can unblock later in Settings.', confirmText: 'Block', danger: true });
  if (!ok) return false;
  try { await api.safety.block(user.id); toast(`${user.firstName} is blocked.`, { type: 'success' }); onDone?.(); return true; }
  catch (e) { toast(friendlyError(e), { type: 'error' }); return false; }
}

function fact(label, value) { return value ? h('div', { class: 'fact' }, h('small', label), h('b', value)) : null; }

export function openProfile(user, { actions = null, onBlocked } = {}) {
  const hue = hashHue(user.id || user.firstName);
  const media = (user.media || []).filter((x) => x.status === 'approved' || !x.status);
  const slides = media.map((x) => (x.kind === 'image'
    ? h('img', { src: dataSaver() ? x.thumbUrl || x.url : x.url || x.thumbUrl, alt: `Photo of ${user.firstName}`, loading: 'lazy', decoding: 'async' })
    : h('video', { src: x.url || null, poster: x.posterUrl || null, controls: true, playsinline: true, preload: 'none', 'aria-label': `Video of ${user.firstName}` })));
  if (!slides.length) slides.push(h('div', { class: 'avatar-big', style: { '--hue': hue } }, initials(user.firstName)));

  const body = h('div', null,
    h('div', { class: 'detail-media' }, slides),
    h('div', { class: 'row gap wrap' }, h('span', { class: `badge ${user.role}` }, ROLE_LABEL[user.role]), user.verified ? h('span', { class: 'badge', title: 'Identity verified' }, icon('verified', 14), 'Verified') : user.phoneVerified ? h('span', { class: 'badge soft', title: 'Phone number confirmed. Identity not checked.' }, icon('check', 14), 'Phone verified') : null, presenceLabel(user)),
    user.compatibility ? h('p', { class: 'small match-why' }, [user.compatibility.score >= 50 ? `${user.compatibility.score}% match` : '', user.compatibility.shared.join(' · ')].filter(Boolean).join(': ')) : null,
    user.bio ? h('p', { class: 'mt' }, user.bio) : null,
    h('div', { class: 'facts' }, fact('Location', [user.city, user.state].filter(Boolean).join(', ')), fact('Children', user.kids ? `${user.kids}${user.kidsAges ? ` · ${user.kidsAges}` : ''}` : ''),
      fact('Work', user.occupation), fact('Faith', user.religion), fact('Looking for', user.intent), fact('More children?', user.openToMoreKids)),
    (user.prompts || []).map((p) => h('div', { class: 'prompt-card' }, h('small', p.prompt), h('p', p.answer))),
    user.availability?.length ? h('div', { class: 'facts' }, fact('Usually free', user.availability.join(', '))) : null,
    user.interests?.length ? h('div', { class: 'chips' }, user.interests.map((i) => h('span', { class: 'chip chip-static' }, i))) : null,
    actions ? h('div', { class: 'row gap mt-lg' }, h('button', { class: 'btn btn-outline grow', type: 'button', onClick: () => { m.close(); actions.onPass(); } }, icon('x', 18), 'Pass'), h('button', { class: 'btn btn-primary grow', type: 'button', onClick: () => { m.close(); actions.onLike(); } }, icon('heart', 18), 'Like')) : null,
    h('div', { class: 'row gap mt center', style: { 'justify-content': 'center' } },
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onClick: () => openReport(user) }, icon('flag', 16), 'Report'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onClick: async () => { if (await blockUser(user, { onDone: onBlocked })) m.close(); } }, icon('lock', 16), 'Block')));
  const m = openModal({ title: `${user.firstName}, ${user.age}`, variant: 'sheet', content: body });
  return m;
}
