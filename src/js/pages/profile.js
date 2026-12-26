import { h, icon } from '../utils.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { ROLE_LABEL } from '../data.js';
import { avatar, openModal, withBusy, toast, friendlyError } from '../ui.js';
import { withShell } from '../components/shell.js';
import { profileForm } from '../components/profile-form.js';
import { mediaManager } from '../components/media-manager.js';
import { refreshUser } from '../session.js';

function strengthOf(u) {
  const photos = (u.media || []).filter((m) => m.kind === 'image').length;
  const videos = (u.media || []).filter((m) => m.kind === 'video').length;
  let s = 10;
  if (u.bio && u.bio.length >= 40) s += 25; else if (u.bio) s += 12;
  s += Math.min(photos, 3) * 12; s += Math.min(videos, 2) * 10;
  if ((u.interests || []).length >= 3) s += 10;
  if (u.occupation) s += 5; if (u.intent) s += 4;
  return Math.min(100, s);
}

export default function profilePage({ user }) {
  const root = h('div');
  const media = mediaManager({ media: user.media || [], onChange: async () => { try { await refreshUser(); } catch { /* ignore */ } paint(); } });

  function openEdit() {
    const u = store.get('user');
    const form = profileForm(u, { includeLocation: true });
    const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Save changes');
    const m = openModal({ title: 'Edit profile', variant: 'sheet', content: h('form', { novalidate: true, onSubmit: (e) => {
      e.preventDefault();
      if (!form.validate()) return;
      withBusy(btn, async () => {
        try { const r = await api.me.update(form.values()); store.set({ user: r.user }); m.close(); toast('Profile updated.', { type: 'success' }); paint(); }
        catch (err) { toast(friendlyError(err), { type: 'error' }); }
      });
    } }, form.el, btn) });
  }

  function paint() {
    const u = store.get('user');
    const pct = strengthOf(u);
    const hint = !(u.media || []).some((m) => m.kind === 'image') ? 'Add a photo to appear in Discover.' : pct < 100 ? 'Add a video or more details to stand out.' : 'Your profile looks great!';
    root.replaceChildren(
      h('div', { class: 'profile-hero' }, avatar(u, 84), h('div', { class: 'grow' }, h('h1', `${u.firstName}, ${u.age}`), h('div', { class: 'row gap-sm wrap' }, h('span', { class: `badge ${u.role}` }, ROLE_LABEL[u.role]), h('span', { class: 'muted small' }, [u.city, u.state].filter(Boolean).join(', ')))),
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', onClick: openEdit }, icon('edit', 16), 'Edit')),
      h('div', { class: 'card' }, h('div', { class: 'row between' }, h('b', 'Profile strength'), h('b', `${pct}%`)), h('div', { class: 'strength' }, h('i', { style: { width: `${pct}%` } })), h('p', { class: 'muted small mb0' }, hint)),
      h('div', { class: 'card' }, h('h2', 'About me'), u.bio ? h('p', u.bio) : h('p', { class: 'muted' }, 'Add a short bio.'),
        h('div', { class: 'chips' }, (u.interests || []).map((i) => h('span', { class: 'chip chip-static' }, i)))),
      h('div', { class: 'card' }, h('h2', 'Photos and videos'), media.el),
      h('div', { class: 'card' }, h('h2', 'Verification'), h('p', { class: 'muted small' }, 'These confirm your contact details. They are not an identity check.'),
        h('div', { class: 'setting' }, icon('verified', 20), h('div', { class: 'grow' }, 'Phone number', h('small', u.phone || '')), h('span', { class: 'badge' }, 'Confirmed')),
        h('div', { class: 'setting' }, icon('verified', 20), h('div', { class: 'grow' }, 'Email', h('small', u.email || '')), h('span', { class: u.emailVerified ? 'badge' : 'badge warn' }, u.emailVerified ? 'Confirmed' : 'Pending'))));
    // re-attach the (stateful) media manager only once
    const holder = root.querySelectorAll('.card')[2];
    if (holder && !holder.contains(media.el)) holder.append(media.el);
  }
  paint();
  return withShell(root, { active: 'profile', title: 'My profile' });
}
