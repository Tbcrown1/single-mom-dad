// First-run setup after sign-up: about you -> photos & videos -> done.
import { h, icon } from '../utils.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { refreshUser } from '../session.js';
import { logo, withBusy, formAlert, toast, friendlyError, toggle } from '../ui.js';
import { profileForm } from '../components/profile-form.js';
import { privacyControls } from '../components/privacy-controls.js';
import { mediaManager } from '../components/media-manager.js';

export default function onboardingPage({ user }) {
  let step = 0;
  const TOTAL = 2;
  const form = profileForm(user);
  const media = mediaManager({ media: user.media || [] });
  const alert = formAlert();
  const bar = h('i');
  const privacy = { ...(user.settings?.privacy || {}) };
  let hidden = !!user.settings?.paused;
  const saveSettings = async (patch) => {
    try { await api.me.updateSettings(patch); } catch (e) { toast(friendlyError(e), { type: 'error' }); }
  };
  const controls = h('div', { class: 'card' }, h('h2', 'You decide who sees you'),
    privacyControls(privacy, (patch) => { Object.assign(privacy, patch); saveSettings({ privacy: patch }); }),
    h('div', { class: 'setting' }, h('div', { class: 'grow' }, 'Stay hidden for now', h('small', 'Finish your profile now and go live when you feel ready, in Settings.')),
      toggle({ checked: hidden, label: 'Stay hidden for now', onChange: (v) => { hidden = v; saveSettings({ paused: v }); } })));
  const label = h('p', { class: 'step-label' });
  const pane = h('div');
  const next = h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'button' });
  const back = h('button', { class: 'btn btn-ghost btn-block', type: 'button', onClick: () => go(0, true) }, 'Back');

  function go(n, backwards = false) {
    step = n;
    const content = n === 0
      ? h('div', null, h('h1', `Welcome, ${user.firstName}!`), h('p', { class: 'muted' }, 'Starting again takes courage. Take your time: you can change everything later, and you choose who sees you.'), form.el)
      : h('div', null, h('h1', 'Add photos and videos'), controls, h('p', { class: 'muted' }, 'Profiles with a clear photo get far more matches. You can skip and add them later, but you will only appear in Discover once you have at least one photo.'), media.el);
    pane.replaceChildren(h('div', { class: `step-pane ${backwards ? 'back' : ''}` }, content));
    bar.style.width = `${((n + 1) / TOTAL) * 100}%`;
    label.textContent = `Step ${n + 1} of ${TOTAL}`;
    next.textContent = n === 0 ? 'Continue' : (media.items.length ? 'Finish' : 'Skip for now');
    back.hidden = n === 0;
    alert.hide();
    window.scrollTo(0, 0);
  }

  next.addEventListener('click', () => {
    alert.hide();
    if (step === 0) { if (form.validate()) go(1); return; }
    withBusy(next, async () => {
      try {
        await api.me.update({ ...form.values(), onboarded: true });
        await refreshUser();
        toast(hidden ? 'Profile saved. You are hidden until you switch it on in Settings.' : 'Your profile is live. Happy matching!', { type: 'success' });
        navigate('/discover');
      } catch (e) { alert.show(friendlyError(e)); go(0, true); }
    });
  });
  // keep the button label in sync with uploads
  const t = setInterval(() => { if (step === 1 && !next.classList.contains('is-busy')) next.textContent = media.items.length ? 'Finish' : 'Skip for now'; }, 500);

  go(0);
  const el = h('div', { class: 'auth-wrap' },
    h('div', { class: 'auth-top' }, logo(), h('span', { class: 'muted small' }, 'Setting up your profile')),
    h('div', { class: 'auth-main' }, h('div', { class: 'auth-card' },
      h('div', { class: 'progress' }, bar), label, alert.el, pane, h('div', { class: 'stack mt-lg' }, next, back))));
  return { el, title: 'Set up your profile', cleanup: () => clearInterval(t) };
}
