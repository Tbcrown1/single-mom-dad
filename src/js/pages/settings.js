import { h, icon, maskEmail, maskPhone, passwordIssues } from '../utils.js';
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { signOut } from '../session.js';
import { NG_STATES, INCOME_RANGES } from '../data.js';
import { privacyControls } from '../components/privacy-controls.js';
import { toggle, openModal, confirmDialog, field, withBusy, formAlert, toast, friendlyError, applyTheme, avatar } from '../ui.js';
import { withShell } from '../components/shell.js';
import { LANGUAGES, language, setLanguage, t } from '../i18n.js';
import { dataSaver, setDataSaver } from '../prefs.js';
import { disableBiometricLock, enableBiometricLock, isBiometricLockEnabled, isBiometricPlatform } from '../biometrics.js';

export default function settingsPage({ user }) {
  let u = user;
  const s = () => u.settings;

  async function save(patch, okMsg) {
    try { const r = await api.me.updateSettings(patch); u = r.user; store.set({ user: u }); if (okMsg) toast(okMsg, { type: 'success' }); }
    catch (e) { toast(friendlyError(e), { type: 'error' }); }
  }

  const row = (title, desc, control) => h('div', { class: 'setting' }, h('div', { class: 'grow' }, title, desc ? h('small', desc) : null), control);
  const link = (label, ic, onClick, href) => h(href ? 'a' : 'button', { class: 'list-link', type: href ? null : 'button', href, onClick }, h('span', { class: 'row gap-sm' }, icon(ic, 18), label), icon('chevron', 16));
  const section = (title, ...kids) => h('div', { class: 'card' }, h('h2', title), ...kids);

  function changePassword() {
    const cur = field({ label: 'Current password', name: 'current', type: 'password', autocomplete: 'current-password' });
    const nw = field({ label: 'New password', name: 'new', type: 'password', autocomplete: 'new-password' });
    const nw2 = field({ label: 'Confirm new password', name: 'new2', type: 'password', autocomplete: 'new-password' });
    const alert = formAlert();
    const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Change password');
    const m = openModal({ title: 'Change password', content: h('form', { novalidate: true, onSubmit: (e) => {
      e.preventDefault(); alert.hide(); [cur, nw, nw2].forEach((f) => f.setError(''));
      if (!cur.input.value) { cur.setError('Enter your current password.'); return; }
      const issues = passwordIssues(nw.input.value, { email: u.email });
      if (issues.length) { nw.setError(issues.join('. ') + '.'); return; }
      if (nw.input.value !== nw2.input.value) { nw2.setError('Passwords do not match.'); return; }
      withBusy(btn, async () => { try { await api.auth.changePassword({ current: cur.input.value, newPassword: nw.input.value }); m.close(); toast('Password changed. Please log in again.', { type: 'success' }); await signOut({ silent: true }); } catch (err) { alert.show(friendlyError(err)); } });
    } }, alert.el, cur.el, nw.el, nw2.el, btn) });
  }

  async function blocked() {
    const body = h('div', null, h('p', { class: 'muted' }, 'Loading…'));
    openModal({ title: 'Blocked people', content: body });
    try {
      const { items } = await api.safety.blocks();
      body.replaceChildren(...(items.length ? items.map((b) => h('div', { class: 'setting' }, avatar(b, 40), h('div', { class: 'grow' }, b.firstName),
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', onClick: async (e) => { try { await api.safety.unblock(b.id); e.target.closest('.setting').remove(); toast('Unblocked.', { type: 'success' }); } catch (err) { toast(friendlyError(err), { type: 'error' }); } } }, 'Unblock')))
        : [h('p', { class: 'muted' }, 'You have not blocked anyone.')])); 
    } catch (e) { body.replaceChildren(h('p', { class: 'muted' }, friendlyError(e))); }
  }

  function deleteAccount() {
    const pw = field({ label: 'Your password', name: 'pw', type: 'password', autocomplete: 'current-password' });
    const confirmTxt = field({ label: 'Type DELETE to confirm', name: 'confirm', autocomplete: 'off' });
    const alert = formAlert();
    const btn = h('button', { class: 'btn btn-danger btn-block', type: 'submit' }, 'Delete my account forever');
    const m = openModal({ title: 'Delete account', content: h('form', { novalidate: true, onSubmit: (e) => {
      e.preventDefault(); alert.hide();
      if (confirmTxt.value !== 'DELETE') { confirmTxt.setError('Type DELETE in capital letters.'); return; }
      if (!pw.input.value) { pw.setError('Enter your password.'); return; }
      withBusy(btn, async () => { try { await api.auth.deleteAccount({ password: pw.input.value }); m.close(); await signOut({ silent: true }); toast('Your account has been deleted.'); } catch (err) { alert.show(friendlyError(err)); } });
    } }, h('p', { class: 'muted' }, 'This permanently deletes your profile, photos, videos, matches and messages. This cannot be undone.'), alert.el, pw.el, confirmTxt.el, btn) });
  }

  const biometricControl = (() => {
    if (!isBiometricPlatform()) return null;
    let control;
    control = toggle({
      checked: isBiometricLockEnabled(),
      label: 'Biometric app lock',
      onChange: async (enabled) => {
        if (!enabled) {
          disableBiometricLock();
          toast('Biometric app lock disabled.', { type: 'success' });
          return;
        }
        const result = await enableBiometricLock();
        if (result.enabled) {
          toast('Biometric app lock enabled. The app will lock when you leave it.', { type: 'success' });
        } else {
          control.setAttribute('aria-checked', 'false');
          toast(result.reason || 'Biometric authentication could not be enabled.', { type: 'error' });
        }
      },
    });
    return control;
  })();

  const themeSel = h('select', { class: 'input select', 'aria-label': 'Theme', onChange: (e) => applyTheme(e.target.value) },
    [['system', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => h('option', { value: v }, l)));
  try { themeSel.value = localStorage.getItem('smd_theme') || 'system'; } catch { /* ignore */ }
  const langSel = h('select', { class: 'input select', 'aria-label': 'Language', onChange: (e) => { setLanguage(e.target.value); location.reload(); } },
    LANGUAGES.map(([v, l]) => h('option', { value: v, selected: language() === v }, l)));

  async function exportData() {
    try {
      const data = await api.account.exportData();
      const text = JSON.stringify(data, null, 2);
      const file = new File([text], 'my-single-mom-dad-data.json', { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
      const url = URL.createObjectURL(file);
      const a = h('a', { href: url, download: file.name });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { if (e?.name !== 'AbortError') toast(friendlyError(e), { type: 'error' }); }
  }

  async function devices() {
    const body = h('div', null, h('p', { class: 'muted' }, 'Loading…'));
    openModal({ title: 'Signed-in devices', content: body });
    try {
      const { items } = await api.account.sessions();
      body.replaceChildren(...items.map((d) => h('div', { class: 'setting' }, h('div', { class: 'grow' }, d.label || 'Device', h('small', d.current ? 'This device' : `Last used ${new Date(d.lastUsedAt).toLocaleDateString('en-NG')}`)),
        d.current ? null : h('button', { class: 'btn btn-outline btn-sm', type: 'button', onClick: async (e) => { try { await api.account.revokeSession(d.id); e.target.closest('.setting').remove(); } catch (err) { toast(friendlyError(err), { type: 'error' }); } } }, 'Sign out'))));
    } catch (e) { body.replaceChildren(h('p', { class: 'muted' }, friendlyError(e))); }
  }

  async function invite() {
    const url = CONFIG.PUBLIC_URL;
    const text = 'A private place for Nigerian single moms and dads to meet: single mom&dad.';
    try {
      if (navigator.share) { await navigator.share({ title: 'single mom&dad', text, url }); return; }
      await navigator.clipboard.writeText(`${text} ${url}`);
      toast('Invitation copied. Paste it to a friend.', { type: 'success' });
    } catch (e) { if (e?.name !== 'AbortError') toast('Could not share on this device.', { type: 'error' }); }
  }

  const showSel = h('select', { class: 'input select', 'aria-label': 'Show me', onChange: (e) => save({ discovery: { show: e.target.value } }, 'Saved.') },
    [['opposite', u.role === 'mom' ? 'Single dads' : 'Single moms'], ['all', 'Everyone'], ['mom', 'Single moms'], ['dad', 'Single dads']].map(([v, l]) => h('option', { value: v }, l)));
  showSel.value = s().discovery.show;
  const stateSel = h('select', { class: 'input select', 'aria-label': 'State', onChange: (e) => save({ discovery: { state: e.target.value } }, 'Saved.') }, h('option', { value: '' }, 'All of Nigeria'), NG_STATES.map((x) => h('option', { value: x }, x)));
  stateSel.value = s().discovery.state || '';

  const content = h('div', null,
    h('div', { class: 'page-head' }, h('h1', 'Settings')),
    section('Account', row('Email', maskEmail(u.email)), row('Phone', maskPhone(u.phone)), link('Change password', 'lock', changePassword), link('Signed-in devices', 'user', devices), link('Download my data', 'upload', exportData),
      link('Log out of all devices', 'logout', async () => { if (await confirmDialog({ title: 'Log out everywhere?', message: 'You will be signed out on every device, including this one.', confirmText: 'Log out everywhere' })) { try { await api.auth.logoutAll(); } catch { /* still sign out here */ } await signOut({ silent: true }); } })),
    biometricControl ? section('Security', row('Biometric app lock', 'Require your enrolled strong biometric when returning to the app.', biometricControl)) : null,
    section('Discovery', row('Show me', null, showSel), row('Location', null, stateSel),
      row('Pause my profile', 'Hide from Discover without deleting anything.', toggle({ checked: s().paused, label: 'Pause my profile', onChange: (v) => save({ paused: v }, v ? 'Profile paused.' : 'Profile visible again.') }))),
    section('Notifications', [['matches', 'New matches'], ['messages', 'Messages'], ['calls', 'Calls']].map(([k, l]) => row(l, null, toggle({ checked: s().notifications[k], label: l, onChange: (v) => save({ notifications: { [k]: v } }) })))),
    section('Privacy', privacyControls(s().privacy, (patch) => save({ privacy: patch })), row('Monthly income range', 'Only you can see this.', h('select', { class: 'input select', 'aria-label': 'Monthly income range', onChange: async (e) => {
      try { const r = await api.me.update({ incomeRange: e.target.value }); u = r.user || u; store.set({ user: u }); toast('Saved.', { type: 'success' }); } catch (err) { toast(friendlyError(err), { type: 'error' }); }
    } }, [['', 'Not set'], ...INCOME_RANGES.map((v) => [v, v])].map(([v, l]) => h('option', { value: v, selected: (u.incomeRange || '') === v }, l)))), row('Hide when I am online', 'No green Online or Last seen on your card.', toggle({ checked: s().privacy.hideLastActive, label: 'Hide online status', onChange: (v) => save({ privacy: { hideLastActive: v } }) })), link('Blocked people', 'lock', blocked)),
    section('Appearance', row('Theme', null, themeSel), row('Language', 'Main screens. Some text stays in English.', langSel),
      row('Data saver', 'Smaller photos and fewer effects.', toggle({ checked: dataSaver(), label: 'Data saver', onChange: (v) => setDataSaver(v) }))),
    section('Help and safety', link('Safety tips', 'shield', null, '#/safety'), link('Plan a safe first date', 'check', null, '#/date-plan'),
      link('Success stories', 'heart', null, '#/stories'), link('Invite a friend', 'users', invite), link('Community guidelines', 'flag', null, '#/guidelines'), link('Child safety', 'shield', null, '#/child-safety'), link('Contact support', 'message', null, `mailto:${CONFIG.SUPPORT_EMAIL}`), link('Terms of Use', 'info', null, '#/terms'), link('Privacy Policy', 'info', null, '#/privacy')),
    h('div', { class: 'stack mt-lg' }, h('button', { class: 'btn btn-outline btn-block', type: 'button', onClick: () => signOut() }, icon('logout', 18), 'Log out'),
      h('button', { class: 'btn btn-danger-ghost btn-block', type: 'button', onClick: deleteAccount }, icon('trash', 18), 'Delete my account')));
  return withShell(content, { active: 'settings', title: 'Settings' });
}
