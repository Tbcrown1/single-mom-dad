// Discover: swipe deck (drag, buttons or arrow keys), filters, match celebration.
import { h, icon, initials, hashHue } from '../utils.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { ROLE_LABEL, NG_STATES } from '../data.js';
import { openModal, toast, avatar, selectField, emptyState, friendlyError, withBusy } from '../ui.js';
import { withShell } from '../components/shell.js';
import { openProfile } from '../components/profile-sheet.js';

export default function discoverPage({ user }) {
  let queue = [];
  let loading = false;
  let exhausted = false;
  let busy = false;
  let filters = {};
  const deck = h('div', { class: 'deck', 'aria-live': 'polite' });
  const actions = h('div', { class: 'deck-actions' });
  const hasPhoto = (user.media || []).some((m) => m.kind === 'image');

  async function fill() {
    if (loading || exhausted) return;
    loading = true;
    try {
      const { items } = await api.discover.list(filters);
      const seen = new Set(queue.map((q) => q.id));
      const fresh = items.filter((i) => !seen.has(i.id));
      queue.push(...fresh);
      if (!fresh.length) exhausted = true;
    } catch (e) { toast(friendlyError(e), { type: 'error' }); exhausted = true; }
    loading = false;
    render();
  }

  function cardEl(u, isNext) {
    const photo = u.photoUrl;
    const hiddenNote = u.photosHidden ? h('p', { class: 'small muted mb0' }, 'Photos stay private until you both like each other.') : null;
    const mediaCount = (u.media || []).length;
    const el = h('article', { class: `swipe-card ${isNext ? 'is-next' : ''}`, tabindex: isNext ? '-1' : '0', 'aria-label': `${u.firstName}, ${u.age}. ${ROLE_LABEL[u.role]}. Use left arrow to pass, right arrow to like.` },
      h('div', { class: 'sc-media' },
        photo ? h('img', { class: 'cover', src: photo, alt: `Photo of ${u.firstName}`, draggable: 'false', decoding: 'async' }) : h('div', { class: 'avatar-big', style: { '--hue': hashHue(u.id) } }, initials(u.firstName)),
        mediaCount ? h('span', { class: 'sc-count' }, icon('image', 14), mediaCount) : null,
        h('span', { class: 'stamp like' }, 'LIKE'), h('span', { class: 'stamp pass' }, 'PASS')),
      h('div', { class: 'sc-info' },
        h('div', { class: 'row between' }, h('h2', `${u.firstName}, ${u.age}`), u.verified ? h('span', { class: 'badge', title: 'Verified' }, icon('verified', 14), 'Verified') : null),
        hiddenNote, h('div', { class: 'sc-meta' }, h('span', { class: `badge ${u.role}` }, ROLE_LABEL[u.role]), h('span', icon('pin', 14), [u.city, u.state].filter(Boolean).join(', ')), u.kids ? h('span', icon('users', 14), `${u.kids} ${u.kids > 1 ? 'children' : 'child'}`) : null),
        u.bio ? h('p', { class: 'sc-bio' }, u.bio) : null,
        u.interests?.length ? h('div', { class: 'chips' }, u.interests.slice(0, 3).map((i) => h('span', { class: 'chip chip-static' }, i))) : null));
    if (!isNext) enableDrag(el, u);
    return el;
  }

  function enableDrag(el, u) {
    let sx = 0, sy = 0, dx = 0, drag = false, moved = false;
    const likeS = el.querySelector('.stamp.like'), passS = el.querySelector('.stamp.pass');
    el.addEventListener('pointerdown', (e) => { if (busy || e.target.closest('button')) return; drag = true; moved = false; sx = e.clientX; sy = e.clientY; el.setPointerCapture(e.pointerId); el.classList.add('dragging'); });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      dx = e.clientX - sx;
      if (Math.abs(dx) > 6) moved = true;
      el.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
      likeS.style.opacity = String(Math.min(1, Math.max(0, dx / 100)));
      passS.style.opacity = String(Math.min(1, Math.max(0, -dx / 100)));
    });
    const end = () => {
      if (!drag) return;
      drag = false; el.classList.remove('dragging');
      if (dx > 110) decide('like'); else if (dx < -110) decide('pass');
      else { el.style.transform = ''; likeS.style.opacity = '0'; passS.style.opacity = '0'; if (!moved) openDetail(u); }
      dx = 0;
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') openDetail(u); });
  }

  function openDetail(u) {
    openProfile(u, { actions: { onLike: () => decide('like'), onPass: () => decide('pass') }, onBlocked: () => { queue = queue.filter((q) => q.id !== u.id); render(); } });
  }

  async function decide(action) {
    if (busy || !queue.length) return;
    const u = queue[0];
    busy = true;
    const top = deck.querySelector('.swipe-card:not(.is-next)');
    top?.classList.add(action === 'like' ? 'fly-right' : 'fly-left');
    queue.shift();
    try {
      const r = await api.swipe(u.id, action);
      if (r.matched) celebrate(u, r.match);
    } catch (e) {
      // Do not lose a profile when the network/mock request fails.
      // Restore it to the front so the user can retry the same decision.
      if (!queue.some((item) => item.id === u.id)) queue.unshift(u);
      toast(friendlyError(e), { type: 'error' });
    }
    setTimeout(() => { busy = false; render(); if (queue.length < 4) fill(); }, 280);
  }

  function celebrate(u, match) {
    const confetti = Array.from({ length: 18 }, (_, i) => h('span', { class: 'confetti', style: { left: `${(i * 37) % 100}%`, 'animation-delay': `${(i % 6) * 0.15}s` } }, icon('heart', 16)));
    const m = openModal({ dismissible: true, content: h('div', { class: 'match-pop' }, ...confetti,
      h('h2', "It's a match!"), h('p', { class: 'muted' }, `You and ${u.firstName} liked each other.`),
      h('div', { class: 'match-pair' }, avatar(user, 84), avatar(u, 84)),
      h('div', { class: 'stack' }, h('button', { class: 'btn btn-primary btn-block', type: 'button', onClick: () => { m.close(); navigate(`/chats/${match.id}`); } }, icon('message', 18), 'Say hello'),
        h('button', { class: 'btn btn-ghost btn-block', type: 'button', onClick: () => m.close() }, 'Keep browsing'))) });
  }

  function render() {
    deck.replaceChildren();
    if (!hasPhoto && !queue.length && !loading) { /* still allow browsing */ }
    if (!queue.length) {
      deck.replaceChildren(loading ? h('div', { class: 'skeleton', style: { height: '100%', 'border-radius': '26px' } })
        : emptyState({ iconName: 'heart', title: 'You are all caught up', text: 'No more profiles match your filters right now. Widen your filters or check back soon.', action: h('button', { class: 'btn btn-primary', type: 'button', onClick: openFilters }, 'Change filters') }));
      actions.hidden = true;
      return;
    }
    actions.hidden = false;
    if (queue[1]) deck.append(cardEl(queue[1], true));
    deck.append(cardEl(queue[0], false));
  }

  function openFilters() {
    const d = user.settings?.discovery || {};
    const show = selectField({ label: 'Show me', name: 'show', options: [{ value: 'opposite', label: user.role === 'mom' ? 'Single dads' : 'Single moms' }, { value: 'all', label: 'Everyone' }, { value: 'mom', label: 'Single moms' }, { value: 'dad', label: 'Single dads' }], value: filters.show || d.show || 'opposite' });
    const ages = Array.from({ length: 53 }, (_, i) => String(18 + i));
    const minAge = selectField({ label: 'Min age', name: 'minAge', options: ages, value: String(filters.minAge || d.minAge || 18) });
    const maxAge = selectField({ label: 'Max age', name: 'maxAge', options: ages, value: String(filters.maxAge || d.maxAge || 70) });
    const state = selectField({ label: 'State', name: 'state', options: NG_STATES, value: filters.state ?? d.state ?? '', placeholder: 'All of Nigeria', required: false });
    const kids = selectField({ label: 'Children', name: 'kids', options: [{ value: '1', label: '1 child' }, { value: '2', label: '2 children' }, { value: '3', label: '3 or more' }], value: filters.kids || '', placeholder: 'Any', required: false });
    const apply = h('button', { class: 'btn btn-primary btn-block', type: 'button' }, 'Show results');
    const m = openModal({ title: 'Filters', variant: 'sheet', content: h('div', null, show.el, h('div', { class: 'row gap' }, h('div', { class: 'grow' }, minAge.el), h('div', { class: 'grow' }, maxAge.el)), state.el, kids.el, apply) });
    apply.addEventListener('click', () => withBusy(apply, async () => {
      if (+minAge.value > +maxAge.value) { maxAge.setError('Max age must be above min age.'); return; }
      filters = { show: show.value, minAge: minAge.value, maxAge: maxAge.value, state: state.value, kids: kids.value };
      try { const r = await api.me.updateSettings({ discovery: { show: show.value, minAge: +minAge.value, maxAge: +maxAge.value, state: state.value } }); store.set({ user: r.user }); } catch { /* filters still apply this session */ }
      queue = []; exhausted = false; m.close(); render(); fill();
    }));
  }

  const onKey = (e) => {
    if (document.querySelector('.backdrop') || /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight') decide('like'); else if (e.key === 'ArrowLeft') decide('pass'); else if (e.key === 'ArrowUp' && queue[0]) openDetail(queue[0]);
  };
  document.addEventListener('keydown', onKey);

  actions.append(
    h('button', { class: 'round pass', type: 'button', 'aria-label': 'Pass', onClick: () => decide('pass') }, icon('x', 30)),
    h('button', { class: 'round info', type: 'button', 'aria-label': 'View full profile', onClick: () => queue[0] && openDetail(queue[0]) }, icon('info', 22)),
    h('button', { class: 'round like', type: 'button', 'aria-label': 'Like', onClick: () => decide('like') }, icon('heart', 32)));

  const content = h('div', null,
    h('div', { class: 'page-head' }, h('h1', 'Discover'), h('button', { class: 'btn btn-outline btn-sm', type: 'button', onClick: openFilters }, icon('sliders', 16), 'Filters')),
    !hasPhoto ? h('div', { class: 'tip' }, icon('image', 18), h('span', 'Add a photo so others can see you.'), h('a', { class: 'link-btn', href: '#/profile' }, 'Add photo')) : null,
    deck, actions, h('p', { class: 'center muted small' }, 'Drag a card, use the buttons, or the arrow keys.'));
  render(); fill();
  return withShell(content, { active: 'discover', title: 'Discover', cleanup: () => document.removeEventListener('keydown', onKey) });
}
