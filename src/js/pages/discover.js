// Discover: today's picks, the swipe deck (online members first), and people who like you.
import { h, icon, initials, hashHue } from '../utils.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { ROLE_LABEL, NG_STATES } from '../data.js';
import { openModal, toast, avatar, selectField, emptyState, friendlyError, withBusy } from '../ui.js';
import { withShell } from '../components/shell.js';
import { openProfile } from '../components/profile-sheet.js';
import { presenceLabel } from '../components/presence.js';
import { dataSaver } from '../prefs.js';
import { t } from '../i18n.js';

export default function discoverPage({ user }) {
  let tab = 'browse';
  let queue = [];
  let cursor = null;
  let loading = false;
  let exhausted = false;
  let busy = false;
  let filters = {};
  let generation = 0; // drops answers that arrive after the tab or filters changed
  const deck = h('div', { class: 'deck', 'aria-live': 'polite' });
  const actions = h('div', { class: 'deck-actions' });
  const likesList = h('div', { class: 'likes-grid', hidden: true });
  const hint = h('p', { class: 'center muted small' });
  const hasPhoto = (user.media || []).some((m) => m.kind === 'image');

  async function fill() {
    if (loading || exhausted || tab === 'likes') return;
    loading = true;
    const mine = generation;
    try {
      const r = tab === 'today' ? await api.discover.daily() : await api.discover.list({ ...filters, ...(cursor ? { cursor } : {}) });
      if (mine !== generation) return;
      const seen = new Set(queue.map((q) => q.id));
      const fresh = r.items.filter((i) => !seen.has(i.id));
      queue.push(...fresh);
      cursor = r.nextCursor || null;
      if (tab === 'today' || !cursor) exhausted = true;
    } catch (e) {
      if (mine !== generation) return;
      toast(friendlyError(e), { type: 'error' }); exhausted = true;
    }
    loading = false;
    render();
  }

  function reload() {
    generation += 1;
    queue = []; cursor = null; exhausted = false; loading = false;
    render();
    if (tab === 'likes') loadLikes(); else fill();
  }

  async function loadLikes() {
    const mine = generation;
    likesList.replaceChildren(h('p', { class: 'muted' }, 'Loading…'));
    try {
      const { items } = await api.discover.likes();
      if (mine !== generation) return;
      likesList.replaceChildren(...(items.length ? items.map((u) => h('button', { class: 'like-tile', type: 'button', onClick: () => openLiker(u) },
        avatar(u, 72), h('b', `${u.firstName}, ${u.age}`), h('small', { class: 'muted' }, u.state), presenceLabel(u)))
        : [emptyState({ iconName: 'heart', title: 'No likes waiting', text: 'When someone likes you, you can answer them here.' })]));
    } catch (e) { likesList.replaceChildren(h('p', { class: 'muted' }, friendlyError(e))); }
  }

  function openLiker(u) {
    const answer = async (action) => {
      try {
        const r = await api.swipe(u.id, action);
        if (r.matched) celebrate(u, r.match);
        loadLikes();
      } catch (e) { toast(friendlyError(e), { type: 'error' }); }
    };
    openProfile(u, { actions: { onLike: () => answer('like'), onPass: () => answer('pass') }, onBlocked: loadLikes });
  }

  function cardEl(u, isNext) {
    const photo = u.photoUrl;
    const hiddenNote = u.photosHidden ? h('p', { class: 'small muted mb0' }, 'Photos stay private until you both like each other.') : null;
    const mediaCount = (u.media || []).length;
    const match = u.compatibility;
    const el = h('article', { class: `swipe-card ${isNext ? 'is-next' : ''}`, tabindex: isNext ? '-1' : '0', 'aria-label': `${u.firstName}, ${u.age}. ${ROLE_LABEL[u.role]}. ${u.presence?.online ? 'Online. ' : ''}Use left arrow to pass, right arrow to like.` },
      h('div', { class: 'sc-media' },
        photo && !(isNext && dataSaver()) ? h('img', { class: 'cover', src: photo, alt: `Photo of ${u.firstName}`, draggable: 'false', decoding: 'async' }) : h('div', { class: 'avatar-big', style: { '--hue': hashHue(u.id) } }, initials(u.firstName)),
        mediaCount ? h('span', { class: 'sc-count' }, icon('image', 14), mediaCount) : null,
        h('span', { class: 'stamp like' }, 'LIKE'), h('span', { class: 'stamp pass' }, 'PASS')),
      h('div', { class: 'sc-info' },
        h('div', { class: 'row between' }, h('h2', `${u.firstName}, ${u.age}`),
          u.verified ? h('span', { class: 'badge', title: 'Identity verified' }, icon('verified', 14), 'Verified') : u.phoneVerified ? h('span', { class: 'badge soft', title: 'Phone number confirmed. Identity not checked.' }, icon('check', 14), 'Phone verified') : null),
        h('div', { class: 'row between wrap gap-sm' }, presenceLabel(u), match && match.score >= 50 ? h('span', { class: 'match-score', title: match.shared.join('. ') }, `${match.score}% match`) : null),
        match?.shared.length ? h('p', { class: 'small match-why' }, match.shared.join(' · ')) : null,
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

  async function undo() {
    if (busy) return;
    busy = true;
    try {
      const { user: back } = await api.undoPass();
      queue = [back, ...queue.filter((q) => q.id !== back.id)];
      render();
    } catch (e) { toast(friendlyError(e)); }
    busy = false;
  }

  function celebrate(u, match) {
    const confetti = dataSaver() ? [] : Array.from({ length: 18 }, (_, i) => h('span', { class: 'confetti', style: { left: `${(i * 37) % 100}%`, 'animation-delay': `${(i % 6) * 0.15}s` } }, icon('heart', 16)));
    const m = openModal({ dismissible: true, content: h('div', { class: 'match-pop' }, ...confetti,
      h('h2', "It's a match!"), h('p', { class: 'muted' }, `You and ${u.firstName} liked each other.`),
      h('div', { class: 'match-pair' }, avatar(user, 84), avatar(u, 84)),
      h('div', { class: 'stack' }, h('button', { class: 'btn btn-primary btn-block', type: 'button', onClick: () => { m.close(); navigate(`/chats/${match.id}`); } }, icon('message', 18), 'Say hello'),
        h('button', { class: 'btn btn-ghost btn-block', type: 'button', onClick: () => m.close() }, 'Keep browsing'))) });
  }

  function emptyDeck() {
    if (tab === 'today') {
      return emptyState({ iconName: 'heart', title: "That's today's picks", text: 'New picks arrive tomorrow. You can keep looking around meanwhile.', action: h('button', { class: 'btn btn-primary', type: 'button', onClick: () => setTab('browse') }, t('Browse')) });
    }
    return emptyState({ iconName: 'heart', title: 'You are all caught up', text: 'No more profiles match your filters right now. Widen your filters or check back soon.', action: h('button', { class: 'btn btn-primary', type: 'button', onClick: openFilters }, 'Change filters') });
  }

  function render() {
    const likes = tab === 'likes';
    deck.hidden = likes; likesList.hidden = !likes; hint.hidden = likes;
    hint.textContent = tab === 'today' ? 'A few good matches for today.' : 'People online now come first.';
    deck.replaceChildren();
    if (likes || !queue.length) {
      if (!likes) deck.replaceChildren(loading || !exhausted ? h('div', { class: 'skeleton', style: { height: '100%', 'border-radius': '26px' } }) : emptyDeck());
      actions.hidden = likes;
      // Keep undo reachable after passing the last card.
      actions.classList.toggle('only-undo', !likes);
      return;
    }
    actions.hidden = false;
    actions.classList.remove('only-undo');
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
      m.close(); setTab('browse');
    }));
  }

  const tabs = [['browse', 'Browse'], ['today', 'For today'], ['likes', 'Likes you']].map(([key, label]) =>
    h('button', { class: 'seg', type: 'button', role: 'tab', 'data-key': key, onClick: () => setTab(key) }, t(label)));
  function setTab(key) {
    tab = key;
    tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.key === key)));
    reload();
  }

  const onKey = (e) => {
    if (tab === 'likes' || document.querySelector('.backdrop') || /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight') decide('like'); else if (e.key === 'ArrowLeft') decide('pass'); else if (e.key === 'ArrowUp' && queue[0]) openDetail(queue[0]);
  };
  document.addEventListener('keydown', onKey);

  actions.append(
    h('button', { class: 'round undo', type: 'button', 'aria-label': 'Undo last pass', onClick: undo }, icon('back', 22)),
    h('button', { class: 'round pass', type: 'button', 'aria-label': t('Pass'), onClick: () => decide('pass') }, icon('x', 30)),
    h('button', { class: 'round info', type: 'button', 'aria-label': 'View full profile', onClick: () => queue[0] && openDetail(queue[0]) }, icon('info', 22)),
    h('button', { class: 'round like', type: 'button', 'aria-label': t('Like'), onClick: () => decide('like') }, icon('heart', 32)));

  const content = h('div', null,
    h('div', { class: 'page-head' }, h('h1', t('Discover')), h('button', { class: 'btn btn-outline btn-sm', type: 'button', onClick: openFilters }, icon('sliders', 16), t('Filters'))),
    h('div', { class: 'segmented', role: 'tablist' }, tabs),
    !hasPhoto ? h('div', { class: 'tip' }, icon('image', 18), h('span', 'Add a photo so others can see you.'), h('a', { class: 'link-btn', href: '#/profile' }, 'Add photo')) : null,
    deck, likesList, actions, hint);
  setTab('browse');
  return withShell(content, { active: 'discover', title: 'Discover', cleanup: () => { generation += 1; document.removeEventListener('keydown', onKey); } });
}
