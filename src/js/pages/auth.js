// Login, registration wizard, OTP, forgot password, reset password, recover email/phone.
import { h, icon, normalizeNgPhone, normalizeEmail, isValidEmail, isValidName, ageFromDob, dobBound, passwordRules, passwordIssues, passwordScore, maskPhone, getCaptchaToken } from '../utils.js';
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { navigate, safeNext } from '../router.js';
import { signIn } from '../session.js';
import { NG_STATES, INCOME_RANGES } from '../data.js';
import { field, selectField, checkbox, otpInput, startCountdown, withBusy, formAlert, toast, logo, friendlyError } from '../ui.js';

function authFrame(content, { back = '/', title } = {}) {
  const el = h('div', { class: 'auth-wrap' },
    h('div', { class: 'auth-top' }, h('a', { href: '#/', 'aria-label': 'Home' }, logo()), back ? h('a', { class: 'btn btn-ghost btn-sm', href: `#${back}` }, icon('back', 16), 'Back') : null),
    h('div', { class: 'auth-main' }, h('div', { class: 'auth-card' }, content)));
  return { el, title };
}

function announceDemo(r) {
  if (CONFIG.MODE === 'mock' && r?._demoNotice) toast(r._demoNotice, { duration: 20000 });
  if (CONFIG.MODE === 'mock' && r?._demoCode) toast(`Demo mode: your code is ${r._demoCode}`, { duration: 20000 });
}

// ---------------------------------------------------------------- login
export function loginPage({ query }) {
  const identifier = field({ label: 'Email or phone number', name: 'identifier', autocomplete: 'username', placeholder: 'you@example.com or 0706 000 0000' });
  const password = field({ label: 'Password', name: 'password', type: 'password', autocomplete: 'current-password' });
  const alert = formAlert();
  const btn = h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'submit' }, 'Log in');
  const form = h('form', { novalidate: true, onSubmit: (e) => {
    e.preventDefault(); alert.hide(); identifier.setError(''); password.setError('');
    const id = identifier.value;
    if (!(isValidEmail(normalizeEmail(id)) || normalizeNgPhone(id))) { identifier.setError('Enter a valid email or Nigerian phone number.'); identifier.focus(); return; }
    if (!password.input.value) { password.setError('Enter your password.'); password.focus(); return; }
    withBusy(btn, async () => {
      try {
        const r = await api.auth.login({ identifier: id, password: password.input.value, captcha: await getCaptchaToken() });
        if (r.challengeId) {
          store.set({ pending: { id: r.challengeId, purpose: 'login', maskedTo: r.maskedTo, next: safeNext(query.next) } });
          announceDemo(r); navigate('/otp');
        } else { signIn(r.user); navigate(r.user.onboarded ? safeNext(query.next) : '/onboarding'); }
      } catch (err) { alert.show(friendlyError(err)); }
    });
  } },
  h('h1', 'Welcome back'), h('p', { class: 'muted' }, 'Log in to continue.'), alert.el, identifier.el, password.el,
  h('div', { class: 'auth-links' }, h('a', { href: '#/forgot' }, 'Forgot password?'), h('a', { href: '#/recover' }, 'Forgot your email or phone?')),
  btn, h('p', { class: 'center mt' }, 'New here? ', h('a', { href: '#/register' }, 'Create an account')));
  return authFrame(form, { title: 'Log in' });
}

// ---------------------------------------------------------------- OTP
export function otpPage() {
  const p = store.get('pending');
  if (!p) { navigate('/login', { replace: true }); return h('div'); }
  const alert = formAlert();
  const trust = p.purpose === 'login' ? checkbox({ name: 'trust', label: 'Trust this device for 30 days' }) : null;
  const resend = h('button', { class: 'link-btn', type: 'button' }, 'Resend code');
  let stopCount = startCountdown(resend, CONFIG.OTP.RESEND_SECONDS);
  let busy = false;

  const otp = otpInput({ length: CONFIG.OTP.LENGTH, onComplete: async (code) => {
    if (busy) return; busy = true; alert.hide(); otp.setError('');
    try {
      const r = await api.auth.verifyOtp({ challengeId: p.id, code, trustDevice: !!trust?.checked });
      signIn(r.user);
      toast(p.purpose === 'register' ? 'Phone verified. Welcome!' : 'Welcome back!', { type: 'success' });
      navigate(p.purpose === 'register' || !r.user.onboarded ? '/onboarding' : safeNext(p.next));
    } catch (err) {
      if (err.code === 'signup_failed') alert.show(err.message);
      else otp.setError(friendlyError(err));
      if (err.code === 'too_many_attempts' || err.code === 'expired_code') alert.show('Please request a new code.');
      otp.clear();
    } finally { busy = false; }
  } });

  resend.addEventListener('click', async () => {
    try { const r = await api.auth.resendOtp(p.id); announceDemo(r); toast('A new code is on its way.', { type: 'success' }); otp.clear(); stopCount(); stopCount = startCountdown(resend, CONFIG.OTP.RESEND_SECONDS); }
    catch (err) { alert.show(friendlyError(err)); }
  });

  const el = h('div', { class: 'center' },
    h('div', { class: 'empty-icon', style: { margin: '0 auto 12px', width: '64px', height: '64px', display: 'grid', 'place-items': 'center', 'border-radius': '50%', background: 'var(--primary-50)', color: 'var(--primary)' } }, icon('lock', 28)),
    h('h1', 'Enter your code'), h('p', { class: 'muted' }, `We sent a ${CONFIG.OTP.LENGTH}-digit code by SMS to ${p.maskedTo || 'your phone'}. It expires in 5 minutes.`),
    alert.el, otp.el, trust ? h('div', { style: { 'text-align': 'left', 'margin-top': '14px' } }, trust.el) : null,
    h('p', { class: 'mt' }, "Didn't get it? ", resend),
    p.purpose === 'register' ? h('p', { class: 'small muted' }, 'No code? You may already have an account. ', h('a', { href: '#/login' }, 'Log in'), ' or ', h('a', { href: '#/forgot' }, 'reset your password'), '.') : null,
    h('p', { class: 'small' }, h('a', { href: p.purpose === 'register' ? '#/register' : '#/login' }, p.purpose === 'register' ? 'Wrong number? Go back' : 'Back to log in')),
    CONFIG.MODE === 'mock' ? h('p', { class: 'demo-note' }, 'Demo mode: the code appears in a pop-up at the bottom of the screen instead of an SMS.') : null);
  requestAnimationFrame(() => otp.focus());
  const view = authFrame(el, { back: null, title: 'Verify' });
  view.cleanup = () => stopCount();
  return view;
}

// ---------------------------------------------------------------- password strength widget
function strength(input, getEmail) {
  const meter = h('div', { class: 'pw-meter', 'data-s': '0', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
  const list = h('ul', { class: 'rules' });
  const upd = () => {
    const v = input.value;
    meter.dataset.s = String(passwordScore(v));
    list.replaceChildren(...passwordRules(v).map((r) => h('li', { class: r.ok ? 'ok' : '' }, r.text)));
  };
  input.addEventListener('input', upd); upd();
  return { el: h('div', null, meter, list), issues: () => passwordIssues(input.value, { email: getEmail?.() }) };
}

// ---------------------------------------------------------------- register wizard
export function registerPage() {
  const data = { role: '' };
  let step = 0;
  const TOTAL = 4;
  const alert = formAlert();
  const pane = h('div');
  const bar = h('i');
  const label = h('p', { class: 'step-label' });
  const next = h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'button' });
  const prev = h('button', { class: 'btn btn-ghost btn-block', type: 'button', onClick: () => go(step - 1) }, 'Back');
  let stepApi = null;
  const hp = h('input', { class: 'hp', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' });

  const builders = [
    // 1. role
    () => {
      const mk = (role, name, hue, text) => {
        const b = h('button', { type: 'button', class: 'role-card', 'aria-pressed': String(data.role === role), onClick: () => { data.role = role; cards.forEach((c) => c.setAttribute('aria-pressed', String(c === b))); err.textContent = ''; } },
          h('span', { class: 'em', style: { background: `hsl(${hue} 60% 50%)` } }, name[0]), h('strong', name), h('span', { class: 'muted small' }, text));
        return b;
      };
      const err = h('p', { class: 'field-error' });
      const cards = [mk('mom', 'Single mom', 335, 'Raising my children on my own'), mk('dad', 'Single dad', 215, 'Raising my children on my own')];
      return { el: h('div', null, h('h1', 'I am a…'), h('p', { class: 'muted' }, 'This community is only for single moms and single dads.'), h('div', { class: 'role-cards' }, cards), err),
        validate: () => { if (!data.role) { err.textContent = 'Choose one to continue.'; return false; } return true; }, collect: () => {} };
    },
    // 2. details
    () => {
      const f = {
        firstName: field({ label: 'First name', name: 'firstName', autocomplete: 'given-name', value: data.firstName || '', maxlength: 40 }),
        lastName: field({ label: 'Last name', name: 'lastName', autocomplete: 'family-name', value: data.lastName || '', maxlength: 40, hint: 'Only your first name is shown to others.' }),
        dob: field({ label: 'Date of birth', name: 'dob', type: 'date', autocomplete: 'bday', value: data.dob || '', max: dobBound(CONFIG.MIN_AGE), min: dobBound(90) }),
        phone: field({ label: 'Nigerian mobile number', name: 'phone', type: 'tel', autocomplete: 'tel-national', inputmode: 'tel', prefix: '+234', value: data.phoneRaw || '', placeholder: '706 000 0000', hint: 'We will send a code by SMS.' }),
        email: field({ label: 'Email address', name: 'email', type: 'email', autocomplete: 'email', value: data.email || '', inputmode: 'email' }),
      };
      return { el: h('div', null, h('h1', 'Your details'), h('div', { class: 'row gap wrap' }, h('div', { class: 'grow' }, f.firstName.el), h('div', { class: 'grow' }, f.lastName.el)), f.dob.el, f.phone.el, f.email.el),
        validate() {
          Object.values(f).forEach((x) => x.setError(''));
          let ok = true; const bad = (x, m) => { if (ok) x.focus(); x.setError(m); ok = false; };
          if (!isValidName(f.firstName.value)) bad(f.firstName, 'Enter your first name (letters only).');
          if (!isValidName(f.lastName.value)) bad(f.lastName, 'Enter your last name (letters only).');
          const age = ageFromDob(f.dob.value);
          if (!f.dob.value || age < 0) bad(f.dob, 'Enter your date of birth.'); else if (age < CONFIG.MIN_AGE) bad(f.dob, `You must be at least ${CONFIG.MIN_AGE} years old to join.`); else if (age > 90) bad(f.dob, 'Please check your date of birth.');
          if (!normalizeNgPhone(f.phone.value)) bad(f.phone, 'Enter a valid Nigerian mobile number, e.g. 706 000 0000.');
          if (!isValidEmail(normalizeEmail(f.email.value))) bad(f.email, 'Enter a valid email address.');
          return ok;
        },
        collect() { data.firstName = f.firstName.value; data.lastName = f.lastName.value; data.dob = f.dob.value; data.phoneRaw = f.phone.value; data.phone = normalizeNgPhone(f.phone.value); data.email = normalizeEmail(f.email.value); } };
    },
    // 3. security + location
    () => {
      const pw = field({ label: 'Create a password', name: 'password', type: 'password', autocomplete: 'new-password', maxlength: 128 });
      const pw2 = field({ label: 'Confirm password', name: 'password2', type: 'password', autocomplete: 'new-password', maxlength: 128 });
      const meter = strength(pw.input, () => data.email);
      const state = selectField({ label: 'State', name: 'state', options: NG_STATES, value: data.state || '', placeholder: 'Select your state' });
      const city = field({ label: 'City / town', name: 'city', value: data.city || '', required: false, maxlength: 60, autocomplete: 'address-level2' });
      const income = selectField({ label: 'Monthly income range (optional, only you see it)', name: 'incomeRange', options: INCOME_RANGES, value: data.incomeRange || '', placeholder: 'Select', required: false });
      if (data.password) { pw.input.value = data.password; pw2.input.value = data.password; pw.input.dispatchEvent(new Event('input')); }
      return { el: h('div', null, h('h1', 'Secure your account'), pw.el, meter.el, pw2.el, state.el, city.el, income.el),
        validate() {
          [pw, pw2, state].forEach((x) => x.setError(''));
          const issues = meter.issues();
          if (issues.length) { pw.setError(issues.join('. ') + '.'); pw.focus(); return false; }
          if (pw.input.value !== pw2.input.value) { pw2.setError('Passwords do not match.'); pw2.focus(); return false; }
          if (!state.value) { state.setError('Choose your state.'); return false; }
          return true;
        },
        collect() { data.password = pw.input.value; data.state = state.value; data.city = city.value; data.incomeRange = income.value; } };
    },
    // 4. confirmations
    () => {
      const c1 = checkbox({ name: 'nigerian', label: 'I am a Nigerian citizen or I live in Nigeria.', checked: !!data.confirmNigerian });
      const c2 = checkbox({ name: 'single', label: 'I am a single parent (widowed, divorced, separated or never married) with at least one child.', checked: !!data.confirmSingleParent });
      const c3 = checkbox({ name: 'terms', label: h('span', 'I agree to the ', h('a', { href: '#/terms', target: '_blank', rel: 'noopener' }, 'Terms'), ' and ', h('a', { href: '#/privacy', target: '_blank', rel: 'noopener' }, 'Privacy Policy'), ', and consent to my data being processed as described.'), checked: !!data.acceptTerms });
      return { el: h('div', null, h('h1', 'Almost done'), h('p', { class: 'muted' }, 'This keeps the community safe and genuine. Misleading answers can lead to removal.'), c1.el, c2.el, c3.el),
        validate() {
          [c1, c2, c3].forEach((c) => c.setError(''));
          const bad = [c1, c2, c3].find((c) => !c.checked);
          if (bad) { bad.setError('Please tick this box to continue.'); return false; }
          return true;
        },
        collect() { data.confirmNigerian = c1.checked; data.confirmSingleParent = c2.checked; data.acceptTerms = c3.checked; } };
    },
  ];

  function go(n, back = n < step) {
    step = Math.max(0, Math.min(TOTAL - 1, n));
    stepApi = builders[step]();
    pane.replaceChildren(h('div', { class: `step-pane ${back ? 'back' : ''}` }, stepApi.el));
    bar.style.width = `${((step + 1) / TOTAL) * 100}%`;
    label.textContent = `Step ${step + 1} of ${TOTAL}`;
    next.textContent = step === TOTAL - 1 ? 'Create account & send code' : 'Continue';
    prev.hidden = step === 0;
    alert.hide();
    pane.querySelector('input,button.role-card')?.focus({ preventScroll: true });
  }

  next.addEventListener('click', () => {
    alert.hide();
    if (!stepApi.validate()) return;
    stepApi.collect();
    if (step < TOTAL - 1) { go(step + 1, false); return; }
    withBusy(next, async () => {
      try {
        const r = await api.auth.register({
          role: data.role, firstName: data.firstName, lastName: data.lastName, dob: data.dob, phone: data.phone, email: data.email, password: data.password,
          state: data.state, city: data.city, incomeRange: data.incomeRange, confirmNigerian: true, confirmSingleParent: true, acceptTerms: true, website: hp.value, captcha: await getCaptchaToken(),
        });
        store.set({ pending: { id: r.challengeId, purpose: 'register', maskedTo: r.maskedTo || maskPhone(data.phone) } });
        data.password = ''; data.phoneRaw = '';
        announceDemo(r); navigate('/otp');
      } catch (err) {
        if (err.details) {
          const map = { role: 0, firstName: 1, lastName: 1, dob: 1, phone: 1, email: 1, password: 2, state: 2, confirm: 3 };
          const first = Object.keys(err.details)[0];
          go(map[first] ?? step, true);
        }
        alert.show(friendlyError(err));
      }
    });
  });

  go(0, false);
  const el = h('div', null, h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(TOTAL) }, bar), label, alert.el, pane, hp,
    h('div', { class: 'stack mt-lg' }, next, prev), h('p', { class: 'center mt' }, 'Already a member? ', h('a', { href: '#/login' }, 'Log in')));
  return authFrame(el, { title: 'Join' });
}

// ---------------------------------------------------------------- forgot password -> reset
export function forgotPage() {
  const identifier = field({ label: 'Email or phone number', name: 'identifier', autocomplete: 'username' });
  const alert = formAlert();
  const btn = h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'submit' }, 'Send reset code');
  return authFrame(h('form', { novalidate: true, onSubmit: (e) => {
    e.preventDefault(); alert.hide(); identifier.setError('');
    const id = identifier.value;
    if (!(isValidEmail(normalizeEmail(id)) || normalizeNgPhone(id))) { identifier.setError('Enter a valid email or Nigerian phone number.'); return; }
    withBusy(btn, async () => {
      try {
        const r = await api.auth.forgotPassword(id);
        store.set({ pending: { id: r.challengeId, purpose: 'reset' } });
        announceDemo(r); toast('If an account exists, a code has been sent.', { type: 'success' }); navigate('/reset');
      } catch (err) { alert.show(friendlyError(err)); }
    });
  } }, h('h1', 'Forgot password?'), h('p', { class: 'muted' }, 'Enter the email or phone number you signed up with. If it matches an account, we will send a 6-digit code.'),
  alert.el, identifier.el, btn), { back: '/login', title: 'Forgot password' });
}

export function resetPage() {
  const p = store.get('pending');
  if (!p || p.purpose !== 'reset') { navigate('/forgot', { replace: true }); return h('div'); }
  const alert = formAlert();
  const otp = otpInput({ length: CONFIG.OTP.LENGTH });
  const pw = field({ label: 'New password', name: 'newPassword', type: 'password', autocomplete: 'new-password', maxlength: 128 });
  const pw2 = field({ label: 'Confirm new password', name: 'newPassword2', type: 'password', autocomplete: 'new-password', maxlength: 128 });
  const meter = strength(pw.input);
  const btn = h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'submit' }, 'Reset password');
  return authFrame(h('form', { novalidate: true, onSubmit: (e) => {
    e.preventDefault(); alert.hide(); pw.setError(''); pw2.setError(''); otp.setError('');
    if (otp.value.length !== CONFIG.OTP.LENGTH) { otp.setError('Enter the 6-digit code.'); return; }
    const issues = meter.issues(); if (issues.length) { pw.setError(issues.join('. ') + '.'); return; }
    if (pw.input.value !== pw2.input.value) { pw2.setError('Passwords do not match.'); return; }
    withBusy(btn, async () => {
      try {
        await api.auth.resetPassword({ challengeId: p.id, code: otp.value, newPassword: pw.input.value });
        store.set({ pending: null }); toast('Password changed. Please log in.', { type: 'success' }); navigate('/login');
      } catch (err) { if (err.code === 'invalid_code' || err.code === 'expired_code') otp.setError(err.message); else alert.show(friendlyError(err)); }
    });
  } }, h('h1', 'Reset your password'), h('p', { class: 'muted' }, 'Enter the code we sent, then choose a new password.'), alert.el, otp.el, h('div', { class: 'mt' }), pw.el, meter.el, pw2.el, btn,
  CONFIG.MODE === 'mock' ? h('p', { class: 'demo-note' }, 'Demo mode: the code appears in a pop-up instead of an SMS or email.') : null), { back: '/forgot', title: 'Reset password' });
}

// ---------------------------------------------------------------- forgot email / phone
export function recoverPage() {
  const first = field({ label: 'First name', name: 'firstName', autocomplete: 'given-name' });
  const last = field({ label: 'Last name', name: 'lastName', autocomplete: 'family-name' });
  const dob = field({ label: 'Date of birth', name: 'dob', type: 'date', max: dobBound(CONFIG.MIN_AGE) });
  const alert = formAlert();
  const btn = h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'submit' }, 'Find my account');
  const holder = h('div');
  const form = h('form', { novalidate: true, onSubmit: (e) => {
    e.preventDefault(); alert.hide();
    [first, last, dob].forEach((x) => x.setError(''));
    if (!isValidName(first.value)) { first.setError('Enter your first name.'); return; }
    if (!isValidName(last.value)) { last.setError('Enter your last name.'); return; }
    if (!dob.value) { dob.setError('Enter your date of birth.'); return; }
    withBusy(btn, async () => {
      try {
        const r = await api.auth.recoverIdentifier({ firstName: first.value, lastName: last.value, dob: dob.value, captcha: await getCaptchaToken() });
        holder.replaceChildren(h('div', { class: 'center' }, h('h1', 'Check your messages'),
          h('p', { class: 'muted' }, 'If the details match an account, we have sent a reminder of your sign-in email and phone number (partly hidden) to the contacts we have on file.'),
          r._demoHint ? h('p', { class: 'demo-note' }, `Demo mode: email ${r._demoHint.email}, phone ${r._demoHint.phone}`) : null,
          h('p', { class: 'small muted' }, `Cannot access either? Email ${CONFIG.SUPPORT_EMAIL} from any address and our team will verify you.`),
          h('a', { class: 'btn btn-primary btn-block mt', href: '#/login' }, 'Back to log in')));
        form.hidden = true;
      } catch (err) { alert.show(friendlyError(err)); }
    });
  } }, h('h1', 'Forgot your email or phone?'), h('p', { class: 'muted' }, 'Tell us who you are and we will send a reminder to the contacts on your account. For your security we never show them on this page.'),
  alert.el, h('div', { class: 'row gap wrap' }, h('div', { class: 'grow' }, first.el), h('div', { class: 'grow' }, last.el)), dob.el, btn);
  return authFrame(h('div', null, form, holder), { back: '/login', title: 'Recover account' });
}
