// ===========================================================================
// DEMO BACKEND - for local development and design review ONLY.
// It mimics docs/API.md inside the browser using localStorage so the whole
// frontend can be exercised without a server. It is NOT secure (no real
// hashing cost, no server-side enforcement). Never use MODE 'mock' in production.
// ===========================================================================
import { CONFIG } from './config.js';
import { ApiError } from './errors.js';
import { NG_STATES, INTERESTS, INCOME_RANGES } from './data.js';
import { saveMockBlob, listMockBlobs, deleteMockBlob } from './mock-media-store.js';
import {
  bus, sleep, uid, normalizeNgPhone, normalizeEmail, isValidEmail, isValidName, ageFromDob,
  passwordIssues, maskEmail, maskPhone, cleanText,
} from './utils.js';
import { compatibility } from './shared/compat.js';
import { QUESTIONS, PROMPTS, MAX_PROMPTS, PROMPT_ANSWER_MAX, AVAILABILITY, DAILY_PICKS, DISCOVER_PAGE, MESSAGE_PAGE, ONLINE_WINDOW_MS } from './shared/profile-options.js';

const KEY = 'smd_mock_db_v1';
const SESSION_KEY = 'smd_mock_uid';
const mem = { voice: new Map(), video: new Map() };
let mediaHydrated = false;
let mediaHydration = null;

function makeObjectUrl(blob) {
  try { return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : ''; } catch { return ''; }
}
async function hydrateMockMedia() {
  if (mediaHydrated) return;
  mediaHydration ||= (async () => {
    const records = await listMockBlobs();
    for (const record of records) {
      if (!['voice', 'video'].includes(record.kind) || !record.blob) continue;
      const url = makeObjectUrl(record.blob);
      if (url) mem[record.kind].set(record.id, url);
    }
    mediaHydrated = true;
  })();
  await mediaHydration;
}
async function storeMockBlob(id, kind, blob) {
  if (!blob) return '';
  const url = makeObjectUrl(blob);
  if (url) mem[kind].set(id, url);
  await saveMockBlob(id, kind, blob);
  return url;
}
async function removeMockBlob(id, kind) {
  const url = mem[kind].get(id);
  if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
  mem[kind].delete(id);
  await deleteMockBlob(id);
}

// ---- seed profiles (deterministic) -------------------------------------------
const BIOS = [
  'Raising my little ones and chasing peace of mind. Looking for someone kind, honest and family-minded.',
  'Church on Sundays, jollof on Saturdays. I would love a partner who laughs easily.',
  'Hard-working parent, weekend cook. Ready for something real and drama-free.',
  'My kids are my world. I want a calm, respectful friendship that can grow into more.',
  'Believer, dreamer, early riser. Let us talk about life, family and good food.',
  'Fitness in the morning, business by day, family in the evening. Looking for a genuine connection.',
];
const JOBS = ['Nurse', 'Teacher', 'Civil servant', 'Trader', 'Engineer', 'Banker', 'Entrepreneur', 'Software developer', 'Pharmacist', 'Fashion designer', 'Accountant', 'Farmer'];
const BANDS = ['Under 5', '5 to 12', '13 to 17', 'Mixed ages'];
const MOMS = [['Adaeze', 34, 'Lagos', 'Lekki'], ['Funmilayo', 31, 'Oyo', 'Ibadan'], ['Hauwa', 36, 'Kano', 'Kano'], ['Ngozi', 29, 'Enugu', 'Enugu'], ['Blessing', 33, 'Rivers', 'Port Harcourt'], ['Zainab', 35, 'FCT - Abuja', 'Gwarinpa'], ['Chiamaka', 30, 'Anambra', 'Awka'], ['Temitope', 32, 'Ogun', 'Abeokuta'], ['Ifeoma', 37, 'Imo', 'Owerri'], ['Aisha', 28, 'Kaduna', 'Kaduna'], ['Yetunde', 38, 'Lagos', 'Ikeja'], ['Folake', 34, 'Osun', 'Osogbo']];
const DADS = [['Chukwuemeka', 38, 'Lagos', 'Ajah'], ['Tunde', 36, 'Oyo', 'Ibadan'], ['Ibrahim', 40, 'Kaduna', 'Zaria'], ['Emeka', 35, 'Enugu', 'Enugu'], ['Olumide', 37, 'FCT - Abuja', 'Wuse'], ['Segun', 34, 'Ogun', 'Abeokuta'], ['Uche', 39, 'Delta', 'Asaba'], ['Musa', 41, 'Kano', 'Kano'], ['Kelechi', 33, 'Rivers', 'Port Harcourt'], ['Babatunde', 42, 'Lagos', 'Surulere'], ['Daniel', 36, 'Plateau', 'Jos'], ['Samuel', 38, 'Edo', 'Benin City']];

function buildSeeds() {
  const make = (list, role) => list.map(([firstName, age, state, city], i) => {
    const n = (role === 'mom' ? 0 : 50) + i;
    return {
      id: `seed_${role}_${i}`, role, firstName, age, state, city, seed: true,
      kids: 1 + (i % 3), kidsAges: BANDS[i % BANDS.length], occupation: JOBS[(i * 5 + (role === 'dad' ? 3 : 0)) % JOBS.length],
      religion: ['Christian', 'Muslim', 'Christian', 'Prefer not to say'][i % 4], intent: ['Serious relationship', 'Marriage', 'Friendship first'][i % 3],
      openToMoreKids: ['Maybe', 'Yes', 'No'][i % 3], bio: BIOS[n % BIOS.length],
      interests: [0, 1, 2].map((k) => INTERESTS[(n + k * 3) % INTERESTS.length]), media: [], photoUrl: '',
      likesBack: i % 3 !== 0 || i % 5 === 1, likedYou: i % 5 === 1,
      // Demo presence: every third sample member is online, the rest were here earlier.
      minutesAgo: i % 3 === 0 ? 0 : i * 47 + (role === 'dad' ? 11 : 3),
      answers: Object.fromEntries(QUESTIONS.map((q, k) => [q.key, q.options[(i + k) % q.options.length]])),
      prompts: [{ prompt: PROMPTS[n % PROMPTS.length], answer: 'Patient, hopeful and always ready to laugh.' }],
      availability: [AVAILABILITY[i % AVAILABILITY.length], AVAILABILITY[(i + 3) % AVAILABILITY.length]],
    };
  });
  return [...make(MOMS, 'mom'), ...make(DADS, 'dad')];
}
const SEEDS = buildSeeds();

// ---- storage -----------------------------------------------------------------
function freshDb() {
  return { v: 1, users: [], swipes: {}, matches: [], messages: {}, blocks: {}, reports: [], trusted: {}, challenges: {} };
}
let db = (() => {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1) return d; } catch { /* ignore */ }
  return freshDb();
})();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* quota */ }
}

// Upgrade report records written by earlier mock app versions. Existing users
// keep their report history when the mock schema gains IDs and lifecycle dates.
let reportsUpgraded = false;
db.reports = (db.reports || []).map((report) => {
  const createdAt = report.createdAt || report.at || new Date().toISOString();
  const updatedAt = report.updatedAt || report.at || createdAt;
  const upgraded = {
    ...report,
    id: report.id || uid(),
    createdAt,
    updatedAt,
    status: report.status || 'pending',
    reviewedAt: report.reviewedAt || null,
    reviewedBy: report.reviewedBy || null,
    resolution: report.resolution || null,
  };
  if (upgraded.id !== report.id || upgraded.createdAt !== report.createdAt ||
      upgraded.updatedAt !== report.updatedAt || upgraded.reviewedAt !== report.reviewedAt ||
      upgraded.reviewedBy !== report.reviewedBy || upgraded.resolution !== report.resolution) reportsUpgraded = true;
  return upgraded;
});
if (reportsUpgraded) save();

async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const getSessionUid = () => sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
function setSession(userId, remember) {
  sessionStorage.setItem(SESSION_KEY, userId);
  if (remember) localStorage.setItem(SESSION_KEY, userId);
}
function clearSession() { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); }

const findById = (id) => db.users.find((u) => u.id === id) || SEEDS.find((u) => u.id === id);
function isBlockedBetween(a, b) {
  return (db.blocks[a] || []).includes(b) || (db.blocks[b] || []).includes(a);
}
function me() {
  const id = getSessionUid();
  const u = db.users.find((x) => x.id === id) || null;
  if (u && Date.now() - (Date.parse(u.lastActiveAt || 0) || 0) > 30_000) { u.lastActiveAt = new Date().toISOString(); save(); }
  return u;
}
function requireMe() {
  const u = me();
  if (!u) throw new ApiError('unauthorized', 'Please log in to continue.', 401);
  return u;
}

// ---- views -------------------------------------------------------------------
const approvedMedia = (u) => (u.media || []).filter((m) => m.status === 'approved');
// Privacy choices. Blurred photos and a hidden area are on unless the member turns them off.
const blursPhotos = (u) => u.settings?.privacy?.blurPhotos !== false;
const hidesArea = (u) => u.settings?.privacy?.hideArea !== false;
const isMatched = (a, b) => db.matches.some((m) => m.meId === a && m.otherId === b);
// Private mode: only people this member has liked can find them.
const canFind = (x, viewer) => x.settings?.privacy?.privateMode !== true || db.swipes[x.id]?.[viewer.id] === 'like';
// A viewer who may not see clear photos gets only the tiny blurred copy, and no videos.
const blurredMedia = (u) => approvedMedia(u).filter((m) => m.kind === 'image' && m.blurUrl)
  .map((m) => ({ id: m.id, kind: m.kind, url: m.blurUrl, thumbUrl: m.blurUrl, status: m.status }));

// Presence. A member who hides it gets no "online" or "last seen" at all.
const lastActiveMs = (u) => (u.seed ? Date.now() - u.minutesAgo * 60_000 : Date.parse(u.lastActiveAt || u.createdAt || 0) || 0);
function presenceOf(u) {
  if (u.settings?.privacy?.hideLastActive) return null;
  const at = lastActiveMs(u);
  if (!at) return null;
  const online = Date.now() - at < ONLINE_WINDOW_MS;
  return { online, lastSeen: online ? null : new Date(at).toISOString() };
}
// Discovery order: most recently active first, so people online now lead the deck.
// Members who hide activity sit at the start of today.
const activityRank = (u) => (u.settings?.privacy?.hideLastActive ? new Date().setHours(0, 0, 0, 0) : Math.floor(lastActiveMs(u) / 60_000) * 60_000);
const byActivity = (a, b) => activityRank(b) - activityRank(a) || (a.id < b.id ? -1 : 1);

// With no viewer given, the strictest view is returned.
function pub(u, viewer) {
  const own = viewer?.id === u.id;
  const hidden = !own && blursPhotos(u) && !(viewer && isMatched(viewer.id, u.id)) && approvedMedia(u).length > 0;
  const media = hidden ? blurredMedia(u) : approvedMedia(u).map(mediaView);
  const photo = media.find((m) => m.kind === 'image');
  return {
    id: u.id, role: u.role, firstName: u.firstName, age: u.age ?? ageFromDob(u.dob), state: u.state, city: own || !hidesArea(u) ? u.city : '', kids: u.kids, kidsAges: u.kidsAges,
    occupation: u.occupation, religion: u.religion, intent: u.intent, openToMoreKids: u.openToMoreKids, bio: u.bio, interests: u.interests || [],
    // "verified" means an identity check. A confirmed phone number is shown separately.
    verified: !!u.identityVerified, phoneVerified: true, photoUrl: photo?.thumbUrl || photo?.url || '', media, photosHidden: hidden,
    prompts: u.prompts || [], availability: u.availability || [],
    presence: own ? null : presenceOf(u), compatibility: viewer && !own ? compatibility(viewer, u) : null,
  };
}
function mediaView(m) {
  return { id: m.id, kind: m.kind, url: m.kind === 'video' ? mem.video.get(m.id) || '' : m.url, thumbUrl: m.thumbUrl, posterUrl: m.posterUrl, durationSec: m.durationSec, status: m.status };
}
function self(u) {
  return {
    ...pub(u, u), answers: u.answers || {}, incomeRange: u.incomeRange || '', email: u.email, phone: u.phone, lastName: u.lastName, dob: u.dob, onboarded: !!u.onboarded, settings: u.settings,
    media: (u.media || []).map(mediaView), emailVerified: true, phoneVerified: true,
  };
}
const DEFAULT_SETTINGS = () => ({
  discovery: { show: 'opposite', minAge: 18, maxAge: 70, state: '' }, paused: false,
  notifications: { matches: true, messages: true, calls: true }, privacy: { hideLastActive: false, blurPhotos: true, hideArea: true, privateMode: false },
});

// ---- helpers -----------------------------------------------------------------
function newChallenge(purpose, extra = {}) {
  const id = uid();
  const code = String(Math.floor(100000 + Math.random() * 900000));
  db.challenges[id] = { id, purpose, code, attempts: 0, expires: Date.now() + 5 * 60_000, ...extra };
  const ids = Object.keys(db.challenges);
  if (ids.length > 30) delete db.challenges[ids[0]];
  save();
  return db.challenges[id];
}
function checkChallenge(id, code, purpose) {
  const c = db.challenges[id];
  if (!c || c.purpose !== purpose) throw new ApiError('invalid_code', 'That code is not valid. Request a new one.', 400);
  if (Date.now() > c.expires) { delete db.challenges[id]; save(); throw new ApiError('expired_code', 'That code has expired. Request a new one.', 400); }
  if (c.attempts >= 5) throw new ApiError('too_many_attempts', 'Too many wrong attempts. Request a new code.', 429);
  if (String(code) !== c.code) {
    c.attempts++; save();
    throw new ApiError('invalid_code', `Incorrect code. ${5 - c.attempts} attempts left.`, 400);
  }
  return c;
}
function findByIdentifier(identifier) {
  const raw = String(identifier || '').trim();
  const email = normalizeEmail(raw);
  const phone = normalizeNgPhone(raw);
  return db.users.find((u) => (isValidEmail(email) && u.email === email) || (phone && u.phone === phone));
}
// One account per email and per phone number.
const isTaken = (email, phone) => db.users.some((u) => u.email === email || u.phone === phone);
// Sign-up looks the same whether or not the details are taken. Only the owner is told, by SMS.
const OWNER_NOTICE = 'Demo only, SMS to the account owner: you already have an account. Log in or reset your password.';
const SIGNUP_LIMIT = 10;
const SIGNUP_WINDOW = 15 * 60_000;
const recentSignups = () => (db.signupHits || []).filter((t) => Date.now() - t < SIGNUP_WINDOW);
const reply = (o) => o;
const demo = (c) => (CONFIG.MODE === 'mock' ? { _demoCode: c.code } : {});

function validateProfilePatch(b) {
  const out = {};
  const str = (k, max) => { if (b[k] !== undefined) out[k] = cleanText(b[k], max); };
  str('bio', CONFIG.LIMITS.BIO_MAX); str('occupation', 60); str('city', 60);
  for (const k of ['kidsAges', 'religion', 'intent', 'openToMoreKids']) str(k, 40);
  if (b.kids !== undefined) {
    const n = Number(b.kids);
    if (!Number.isInteger(n) || n < 1 || n > 15) throw new ApiError('validation', 'Number of children must be between 1 and 15.', 422);
    out.kids = n;
  }
  if (b.state !== undefined) {
    if (!NG_STATES.includes(b.state)) throw new ApiError('validation', 'Choose a valid Nigerian state.', 422);
    out.state = b.state;
  }
  if (b.interests !== undefined) {
    if (!Array.isArray(b.interests) || b.interests.length > CONFIG.LIMITS.MAX_INTERESTS) throw new ApiError('validation', 'Choose up to 6 interests.', 422);
    out.interests = b.interests.filter((i) => INTERESTS.includes(i));
  }
  if (b.answers !== undefined) {
    out.answers = Object.fromEntries(QUESTIONS.filter((q) => q.options.includes(b.answers?.[q.key])).map((q) => [q.key, b.answers[q.key]]));
  }
  if (b.prompts !== undefined) {
    if (!Array.isArray(b.prompts) || b.prompts.length > MAX_PROMPTS) throw new ApiError('validation', `Choose up to ${MAX_PROMPTS} prompts.`, 422);
    out.prompts = b.prompts.filter((p) => PROMPTS.includes(p?.prompt))
      .map((p) => ({ prompt: p.prompt, answer: cleanText(p.answer, PROMPT_ANSWER_MAX) })).filter((p) => p.answer);
  }
  if (b.availability !== undefined) {
    if (!Array.isArray(b.availability)) throw new ApiError('validation', 'Choose when you are usually free.', 422);
    out.availability = AVAILABILITY.filter((a) => b.availability.includes(a));
  }
  if (b.incomeRange !== undefined) out.incomeRange = INCOME_RANGES.includes(b.incomeRange) ? b.incomeRange : '';
  if (b.onboarded === true) out.onboarded = true;
  return out;
}

// ---- route handlers --------------------------------------------------------------
const routes = [];
const on = (method, re, fn) => routes.push([method, new RegExp(`^${re}$`), fn]);

on('GET', '/auth/csrf', async () => ({ csrfToken: 'mock' }));

on('POST', '/auth/register', async ({ body: b }) => {
  const v = {};
  if (b.website) throw new ApiError('validation', 'Could not process this request.', 400); // honeypot
  if (!['mom', 'dad'].includes(b.role)) v.role = 'Choose single mom or single dad.';
  if (!isValidName(b.firstName || '')) v.firstName = 'Enter a valid first name.';
  if (!isValidName(b.lastName || '')) v.lastName = 'Enter a valid last name.';
  const email = normalizeEmail(b.email); if (!isValidEmail(email)) v.email = 'Enter a valid email address.';
  const phone = normalizeNgPhone(b.phone); if (!phone) v.phone = 'Enter a valid Nigerian mobile number.';
  const age = ageFromDob(b.dob); if (age < CONFIG.MIN_AGE || age > 90) v.dob = `You must be at least ${CONFIG.MIN_AGE} years old.`;
  const issues = passwordIssues(b.password, { email }); if (issues.length) v.password = issues.join('. ');
  if (!NG_STATES.includes(b.state)) v.state = 'Choose your state.';
  if (!b.confirmNigerian || !b.confirmSingleParent || !b.acceptTerms) v.confirm = 'Please accept all the confirmations to continue.';
  if (Object.keys(v).length) throw new ApiError('validation', 'Please fix the highlighted fields.', 422, v);

  if (recentSignups().length >= SIGNUP_LIMIT) throw new ApiError('rate_limited', 'Too many sign-up attempts. Please try again in 15 minutes.', 429);
  db.signupHits = [...recentSignups(), Date.now()];

  const salt = uid();
  if (isTaken(email, phone)) {
    await sha(salt + b.password); // keep timing similar
    const dup = newChallenge('register', { exists: true });
    return reply({ challengeId: dup.id, maskedTo: maskPhone(phone), ...(CONFIG.MODE === 'mock' ? { _demoNotice: OWNER_NOTICE } : {}) });
  }
  const c = newChallenge('register', {
    payload: {
      id: 'user_' + uid().slice(0, 8), role: b.role, firstName: cleanText(b.firstName, 40), lastName: cleanText(b.lastName, 40), email, phone, dob: b.dob,
      state: b.state, city: cleanText(b.city, 60), incomeRange: INCOME_RANGES.includes(b.incomeRange) ? b.incomeRange : '', salt, hash: await sha(salt + b.password), kids: 1, interests: [], bio: '',
      onboarded: false, media: [], settings: DEFAULT_SETTINGS(), failCount: 0, createdAt: new Date().toISOString(),
    },
  });
  return reply({ challengeId: c.id, maskedTo: maskPhone(phone), ...demo(c) });
});

on('POST', '/auth/otp/verify', async ({ body: b }) => {
  const c = db.challenges[b.challengeId];
  const purpose = c?.purpose === 'register' ? 'register' : 'login';
  checkChallenge(b.challengeId, b.code, purpose);
  let user;
  if (purpose === 'register') {
    if (c.exists) { // answers exactly like a wrong code
      c.attempts++; save();
      throw new ApiError('invalid_code', `Incorrect code. ${5 - c.attempts} attempts left.`, 400);
    }
    user = c.payload;
    // Checked again here: another sign-up may have finished since the code was sent.
    if (isTaken(user.email, user.phone)) {
      delete db.challenges[c.id];
      save();
      throw new ApiError('signup_failed', 'We could not finish creating this account. If you have signed up before, log in or reset your password.', 409);
    }
    db.users.push(user);
  } else {
    user = db.users.find((u) => u.id === c.userId);
    if (b.trustDevice) db.trusted[user.id] = true;
  }
  delete db.challenges[c.id];
  save();
  setSession(user.id, !!b.trustDevice);
  return { accessToken: 'mock.' + uid(), user: self(user) };
});

on('POST', '/auth/otp/resend', async ({ body: b }) => {
  const c = db.challenges[b.challengeId];
  if (!c) throw new ApiError('invalid_code', 'Start again to get a new code.', 400);
  c.code = String(Math.floor(100000 + Math.random() * 900000));
  c.expires = Date.now() + 5 * 60_000; c.attempts = 0; save();
  return reply({ ok: true, ...(c.exists ? { _demoNotice: OWNER_NOTICE } : demo(c)) });
});

on('POST', '/auth/login', async ({ body: b }) => {
  const user = findByIdentifier(b.identifier);
  const bad = new ApiError('invalid_credentials', 'Incorrect email/phone or password.', 401);
  if (!user) { await sha('x' + b.password); throw bad; } // keep timing similar
  if (user.lockedUntil && Date.now() < user.lockedUntil) throw new ApiError('locked', 'Too many attempts. Please try again in 15 minutes or reset your password.', 429);
  if ((await sha(user.salt + b.password)) !== user.hash) {
    user.failCount = (user.failCount || 0) + 1;
    if (user.failCount >= 5) { user.lockedUntil = Date.now() + 15 * 60_000; user.failCount = 0; }
    save();
    throw bad;
  }
  user.failCount = 0; save();
  if (db.trusted[user.id]) { setSession(user.id, true); return { accessToken: 'mock.' + uid(), user: self(user) }; }
  const c = newChallenge('login', { userId: user.id });
  return { challengeId: c.id, maskedTo: maskPhone(user.phone), ...demo(c) };
});

on('POST', '/auth/refresh', async () => {
  const u = me();
  if (!u) throw new ApiError('unauthorized', 'Session expired.', 401);
  return { accessToken: 'mock.' + uid(), user: self(u) };
});
on('POST', '/auth/logout', async () => { clearSession(); return {}; });
on('POST', '/auth/logout-all', async () => { const u = me(); if (u) delete db.trusted[u.id]; save(); clearSession(); return {}; });

on('POST', '/auth/password/forgot', async ({ body: b }) => {
  const user = findByIdentifier(b.identifier);
  const c = newChallenge('reset', { userId: user?.id || null });
  // Always the same response whether or not the account exists.
  return { challengeId: c.id, ...(user ? demo(c) : {}) };
});
on('POST', '/auth/password/reset', async ({ body: b }) => {
  const c = checkChallenge(b.challengeId, b.code, 'reset');
  const user = db.users.find((u) => u.id === c.userId);
  if (!user) throw new ApiError('invalid_code', 'That code is not valid. Request a new one.', 400);
  const issues = passwordIssues(b.newPassword, { email: user.email });
  if (issues.length) throw new ApiError('validation', issues.join('. '), 422, { password: issues.join('. ') });
  user.salt = uid(); user.hash = await sha(user.salt + b.newPassword); user.lockedUntil = 0; user.failCount = 0;
  delete db.trusted[user.id]; delete db.challenges[c.id];
  if (getSessionUid() === user.id) clearSession();
  save();
  return { ok: true };
});
on('POST', '/auth/recover', async ({ body: b }) => {
  const full = `${b.firstName || ''} ${b.lastName || ''}`.trim().toLowerCase();
  const user = db.users.find((u) => `${u.firstName} ${u.lastName}`.toLowerCase() === full && u.dob === b.dob);
  // Real backends: ALWAYS return the same generic response and send hints to the verified contacts.
  return { ok: true, ...(user ? { _demoHint: { email: maskEmail(user.email), phone: maskPhone(user.phone) } } : {}) };
});

on('GET', '/me', async () => ({ user: self(requireMe()) }));
on('PATCH', '/me', async ({ body: b }) => {
  const u = requireMe();
  const patch = validateProfilePatch(b);
  if (patch.onboarded && !(u.bio || patch.bio)) throw new ApiError('validation', 'Add a short bio to finish setting up.', 422);
  Object.assign(u, patch); save();
  return { user: self(u) };
});
on('PATCH', '/me/settings', async ({ body: b }) => {
  const u = requireMe();
  const s = u.settings || DEFAULT_SETTINGS();
  if (b.discovery) {
    const d = b.discovery;
    if (d.show && !['opposite', 'mom', 'dad', 'all'].includes(d.show)) throw new ApiError('validation', 'Invalid option.', 422);
    Object.assign(s.discovery, {
      ...(d.show ? { show: d.show } : {}), ...(d.minAge ? { minAge: Math.max(18, +d.minAge) } : {}), ...(d.maxAge ? { maxAge: Math.min(99, +d.maxAge) } : {}),
      ...(d.state !== undefined ? { state: NG_STATES.includes(d.state) ? d.state : '' } : {}),
    });
  }
  if (typeof b.paused === 'boolean') s.paused = b.paused;
  if (b.notifications) for (const k of Object.keys(s.notifications)) if (typeof b.notifications[k] === 'boolean') s.notifications[k] = b.notifications[k];
  if (b.privacy) {
    s.privacy = { ...s.privacy };
    for (const k of ['hideLastActive', 'blurPhotos', 'hideArea', 'privateMode']) if (typeof b.privacy[k] === 'boolean') s.privacy[k] = b.privacy[k];
  }
  u.settings = s; save();
  return { user: self(u) };
});
on('POST', '/me/password', async ({ body: b }) => {
  const u = requireMe();
  if ((await sha(u.salt + b.current)) !== u.hash) throw new ApiError('invalid_credentials', 'Your current password is incorrect.', 401);
  const issues = passwordIssues(b.newPassword, { email: u.email });
  if (issues.length) throw new ApiError('validation', issues.join('. '), 422);
  u.salt = uid(); u.hash = await sha(u.salt + b.newPassword);
  delete db.trusted[u.id];
  clearSession();
  save();
  return { ok: true };
});
on('DELETE', '/me', async ({ body: b }) => {
  const u = requireMe();
  if ((await sha(u.salt + b.password)) !== u.hash) throw new ApiError('invalid_credentials', 'Your password is incorrect.', 401);
  const userId = u.id;
  const matchIds = new Set(db.matches.filter((m) => m.meId === userId || m.otherId === userId).map((m) => m.id));
  for (const matchId of matchIds) {
    for (const message of db.messages[matchId] || []) if (message.type === 'voice') await removeMockBlob(message.id, 'voice');
    delete db.messages[matchId];
  }
  db.matches = db.matches.filter((m) => m.meId !== userId && m.otherId !== userId);
  delete db.swipes[userId];
  for (const swipes of Object.values(db.swipes)) delete swipes[userId];
  delete db.blocks[userId];
  for (const [owner, blocked] of Object.entries(db.blocks)) db.blocks[owner] = blocked.filter((id) => id !== userId);
  db.reports = db.reports.filter((report) => report.by !== userId && report.userId !== userId);
  delete db.trusted[userId];
  for (const [challengeId, challenge] of Object.entries(db.challenges)) {
    if (challenge.userId === userId || challenge.payload?.id === userId) delete db.challenges[challengeId];
  }
  for (const item of u.media || []) if (item.kind === 'video') await removeMockBlob(item.id, 'video');
  for (const id of Object.keys(u.pendingMedia || {})) await removeMockBlob(id, 'video');
  db.users = db.users.filter((x) => x.id !== userId);
  clearSession();
  save();
  return {};
});

// --- media ---
on('GET', '/me/media', async () => ({ items: (requireMe().media || []).map(mediaView) }));
on('POST', '/me/media/uploads', async ({ body: b }) => {
  const u = requireMe();
  const L = CONFIG.LIMITS;
  const kind = String(b.mime || '').startsWith('video/') ? 'video' : 'image';
  const count = (u.media || []).filter((m) => m.kind === kind).length;
  if (kind === 'image' && count >= L.MAX_IMAGES) throw new ApiError('media_limit', `You can upload up to ${L.MAX_IMAGES} photos. Delete one first.`, 409);
  if (kind === 'video' && count >= L.MAX_VIDEOS) throw new ApiError('media_limit', `You can upload up to ${L.MAX_VIDEOS} videos. Delete one first.`, 409);
  if (kind === 'video' && !(b.durationSec > 0 && b.durationSec <= L.VIDEO_MAX_SECONDS + 0.5)) throw new ApiError('validation', 'Videos can be at most 1 minute long.', 422);
  const id = 'media_' + uid().slice(0, 8);
  u.pendingMedia = { ...(u.pendingMedia || {}), [id]: { kind, durationSec: b.durationSec } };
  save();
  return { mediaId: id, uploadUrl: 'mock://upload', headers: {} };
});
on('POST', '/me/media/([^/]+)/complete', async ({ params: [id], body: b }) => {
  const u = requireMe();
  const p = u.pendingMedia?.[id];
  if (!p) throw new ApiError('not_found', 'Upload not found.', 404);
  const item = { id, kind: p.kind, status: 'approved', durationSec: p.durationSec, createdAt: new Date().toISOString() };
  if (p.kind === 'image') { item.url = b.previewUrl; item.thumbUrl = b.previewUrl; item.blurUrl = b.blurUrl || ''; }
  else {
    item.posterUrl = b.posterUrl || '';
    if (b.mockBlob) await storeMockBlob(id, 'video', b.mockBlob);
    else if (b.previewUrl) mem.video.set(id, b.previewUrl);
  }
  delete u.pendingMedia[id];
  u.media = [...(u.media || []), item]; save();
  return { item: mediaView(item) };
});
on('DELETE', '/me/media/([^/]+)', async ({ params: [id] }) => {
  const u = requireMe();
  u.media = (u.media || []).filter((m) => m.id !== id);
  await removeMockBlob(id, 'video');
  save();
  return {};
});

// --- discovery ---
function candidates(u, q = {}) {
  const s = u.settings || DEFAULT_SETTINGS();
  const d = { ...s.discovery, ...Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== '')) };
  const swiped = db.swipes[u.id] || {};
  const blocked = new Set(db.blocks[u.id] || []);
  const wantRole = d.show === 'opposite' ? (u.role === 'mom' ? 'dad' : 'mom') : d.show === 'all' ? null : d.show;
  const pool = [...db.users.filter((x) => x.id !== u.id && x.onboarded && !x.settings?.paused && approvedMedia(x).some((m) => m.kind === 'image')), ...SEEDS];
  return pool.filter((x) => !swiped[x.id] && !blocked.has(x.id) && !isBlockedBetween(u.id, x.id) && (!wantRole || x.role === wantRole)
    && (x.age ?? ageFromDob(x.dob)) >= (+d.minAge || 18) && (x.age ?? ageFromDob(x.dob)) <= (+d.maxAge || 99)
    && canFind(x, u) && (!d.state || x.state === d.state) && (!q.kids || (q.kids === '3' ? x.kids >= 3 : String(x.kids) === q.kids))).sort(byActivity);
}
on('GET', '/discover', async ({ query: q }) => {
  const u = requireMe();
  let list = candidates(u, q);
  if (q.cursor) {
    const [rank, id] = String(q.cursor).split(':');
    list = list.filter((x) => activityRank(x) < Number(rank) || (activityRank(x) === Number(rank) && x.id > id));
  }
  const page = list.slice(0, DISCOVER_PAGE);
  const last = page[page.length - 1];
  return { items: page.map((x) => pub(x, u)), nextCursor: list.length > page.length ? `${activityRank(last)}:${last.id}` : null };
});
// A short list for today, best matches first. It stays the same until tomorrow.
on('GET', '/discover/daily', async () => {
  const u = requireMe();
  const date = new Date().toDateString();
  db.daily ||= {};
  const eligible = candidates(u);
  if (db.daily[u.id]?.date !== date) {
    const score = (x) => compatibility(u, x)?.score ?? 0;
    db.daily[u.id] = { date, ids: [...eligible].sort((a, b) => score(b) - score(a)).slice(0, DAILY_PICKS).map((x) => x.id) };
    save();
  }
  const picks = db.daily[u.id].ids.map((id) => eligible.find((x) => x.id === id)).filter(Boolean).sort(byActivity);
  return { items: picks.map((x) => pub(x, u)), total: db.daily[u.id].ids.length };
});
// People who liked you and are waiting for an answer.
on('GET', '/likes', async () => {
  const u = requireMe();
  const swiped = db.swipes[u.id] || {};
  const wantRole = u.role === 'mom' ? 'dad' : 'mom';
  const pool = [...db.users.filter((x) => db.swipes[x.id]?.[u.id] === 'like' && !x.settings?.paused), ...SEEDS.filter((x) => x.likedYou && x.role === wantRole)];
  return { items: pool.filter((x) => x.id !== u.id && !swiped[x.id] && !isBlockedBetween(u.id, x.id)).sort(byActivity).map((x) => pub(x, u)) };
});
// Takes back the latest pass only. Likes cannot be undone.
on('POST', '/swipes/undo', async () => {
  const u = requireMe();
  const id = db.lastPass?.[u.id];
  const target = id && findById(id);
  if (!target || db.swipes[u.id]?.[id] !== 'pass' || isBlockedBetween(u.id, id)) throw new ApiError('conflict', 'There is no pass to undo.', 409);
  delete db.swipes[u.id][id];
  delete db.lastPass[u.id];
  save();
  return { user: pub(target, u) };
});

on('POST', '/swipes', async ({ body: b }) => {
  const u = requireMe();
  const target = findById(b.userId);
  if (!target || target.id === u.id) throw new ApiError('not_found', 'Profile not found.', 404);
  if (!['like', 'pass'].includes(b.action)) throw new ApiError('validation', 'Choose like or pass.', 422);
  if (isBlockedBetween(u.id, target.id)) throw new ApiError('not_found', 'Profile not found.', 404);
  const prior = db.swipes[u.id] || {};
  if (Object.prototype.hasOwnProperty.call(prior, target.id)) throw new ApiError('conflict', 'You have already responded to this profile.', 409);
  if (!target.seed && (!target.onboarded || !canFind(target, u) || target.settings?.paused || !approvedMedia(target).some((m) => m.kind === 'image'))) {
    throw new ApiError('not_found', 'Profile not found.', 404);
  }
  db.swipes[u.id] = { ...prior, [target.id]: b.action };
  db.lastPass ||= {};
  if (b.action === 'pass') db.lastPass[u.id] = target.id; else delete db.lastPass[u.id];
  let match = null;
  if (b.action === 'like' && (target.seed ? target.likesBack : db.swipes[target.id]?.[u.id] === 'like')) {
    const matchId = 'match_' + uid().slice(0, 8);
    const createdAt = new Date().toISOString();
    db.matches.push({ id: matchId, meId: u.id, otherId: target.id, createdAt });
    if (!target.seed) db.matches.push({ id: matchId, meId: target.id, otherId: u.id, createdAt });
    db.messages[matchId] = [];
    if (target.seed) setTimeout(() => botSay(matchId, 'Hello! It is lovely to match with you. How is your day going?'), 3500);
    match = { id: matchId, user: pub(target, u) };
    bus.emit('match:new', { id: matchId, user: pub(target, u) });
    // One clearly simulated incoming call gives the demo user a way to test
    // accept/decline and the fixed one-minute call screen without a live server.
    if (target.seed) {
      const incomingCallId = 'call_' + uid().slice(0, 8);
      setTimeout(() => {
        if (!db.matches.some((x) => x.id === matchId && x.meId === u.id)) return;
        bus.emit('call:incoming', {
          callId: incomingCallId, matchId, type: 'voice',
          maxSeconds: CONFIG.LIMITS.CALL_SECONDS, peer: pub(target, u),
        });
      }, 12000);
    }
  }
  save();
  return { matched: !!match, match };
});

// --- matches & chat ---
function lastOf(id) { const m = db.messages[id] || []; return m[m.length - 1] || null; }
const msgView = (m) => ({ ...m, audioUrl: m.type === 'voice' ? mem.voice.get(m.id) || '' : undefined });
function setMessageStatus(matchId, messageId, status) {
  const msg = (db.messages[matchId] || []).find((x) => x.id === messageId);
  if (!msg || msg.from !== 'me' || msg.status === 'failed') return;
  const order = ['sending', 'sent', 'delivered', 'read'];
  if (order.indexOf(status) <= order.indexOf(msg.status || 'sent')) return;
  msg.status = status;
  save();
  bus.emit('message:status', { matchId, messageId, status });
}
function botSay(matchId, text, type = 'text') {
  const msgs = db.messages[matchId]; const m = db.matches.find((x) => x.id === matchId);
  if (!msgs || !m) return;
  const outgoing = [...msgs].reverse().find((x) => x.from === 'me' && x.status === 'delivered');
  if (outgoing) setMessageStatus(matchId, outgoing.id, 'read');
  const msg = { id: 'msg_' + uid().slice(0, 8), matchId, from: 'them', type, text, createdAt: new Date().toISOString(), read: false };
  msgs.push(msg); save();
  bus.emit('message:new', { matchId, message: msgView(msg) });
}
const REPLIES = ['That is great to hear! Tell me more about your week.', 'Haha, I like that. What do you enjoy doing with your kids on weekends?', 'Nice! I am free for a voice or video call this weekend if you like.', 'I really appreciate your honesty. What are you looking for?', 'Sounds lovely. Which part of town are you in?'];

on('GET', '/matches', async () => {
  const u = requireMe();
  const items = db.matches.filter((m) => m.meId === u.id && !isBlockedBetween(u.id, m.otherId)).map((m) => {
    const last = lastOf(m.id);
    return { id: m.id, user: pub(findById(m.otherId), u), createdAt: m.createdAt, lastMessage: last && { type: last.type, text: last.text, from: last.from, createdAt: last.createdAt },
      unread: (db.messages[m.id] || []).filter((x) => x.from === 'them' && !x.read).length };
  }).sort((a, b) => new Date(b.lastMessage?.createdAt || b.createdAt) - new Date(a.lastMessage?.createdAt || a.createdAt));
  return { items };
});
function ownMatch(u, id) {
  const m = db.matches.find((x) => x.id === id && x.meId === u.id);
  if (!m || isBlockedBetween(u.id, m.otherId)) throw new ApiError('not_found', 'Conversation not found.', 404);
  return m;
}
on('GET', '/matches/([^/]+)/messages', async ({ params: [id], query: q }) => {
  const u = requireMe(); ownMatch(u, id);
  const messages = db.messages[id] || [];
  // Recover any interrupted mock delivery timer after an app restart.
  messages.filter((x) => x.from === 'me' && x.status === 'sent').forEach((x) => { x.status = 'delivered'; });
  save();
  const at = q.before ? messages.findIndex((x) => x.id === q.before) : -1;
  const end = at >= 0 ? at : messages.length;
  const start = Math.max(0, end - MESSAGE_PAGE);
  const items = messages.slice(start, end);
  return { items: items.map(msgView), nextCursor: start > 0 ? items[0].id : null };
});
on('POST', '/matches/([^/]+)/messages', async ({ params: [id], body: b }) => {
  const u = requireMe(); ownMatch(u, id);
  const clientId = b.clientId ? String(b.clientId).slice(0, 100) : '';
  const existing = clientId && (db.messages[id] || []).find((x) => x.id === clientId);
  if (existing) return { message: msgView(existing) };
  const msg = { id: clientId || ('msg_' + uid().slice(0, 8)), matchId: id, from: 'me', type: b.type, createdAt: new Date().toISOString(), status: 'sent' };
  if (b.type === 'text') {
    const t = cleanText(b.text, CONFIG.LIMITS.MESSAGE_MAX);
    if (!t) throw new ApiError('validation', 'Type a message first.', 422);
    msg.text = t;
  } else if (b.type === 'voice') {
    if (!(b.durationSec >= 1 && b.durationSec <= CONFIG.LIMITS.VOICE_NOTE_MAX_SECONDS + 1)) throw new ApiError('validation', 'Voice notes can be up to 2 minutes.', 422);
    msg.durationSec = Math.round(b.durationSec);
    if (b.mockBlob) await storeMockBlob(msg.id, 'voice', b.mockBlob);
    else if (b.previewUrl) mem.voice.set(msg.id, b.previewUrl);
  } else throw new ApiError('validation', 'Only text and voice notes can be sent. Photos and videos cannot be shared in chat.', 422);
  db.messages[id].push(msg); save();
  setTimeout(() => setMessageStatus(id, msg.id, 'delivered'), 700);
  setTimeout(() => setMessageStatus(id, msg.id, 'read'), 1900);
  setTimeout(() => botSay(id, msg.type === 'voice' ? 'Lovely to hear your voice! Thanks for the voice note.' : REPLIES[Math.floor(Math.random() * REPLIES.length)]), 2600 + Math.random() * 900);
  return { message: msgView(msg) };
});
on('POST', '/matches/([^/]+)/voice-uploads', async ({ params: [id], body: b }) => {
  const u = requireMe(); ownMatch(u, id);
  if (!String(b.mime).startsWith('audio/')) throw new ApiError('validation', 'Only audio can be uploaded as a voice note.', 422);
  if (b.size > CONFIG.LIMITS.VOICE_NOTE_MAX_MB * 1024 * 1024) throw new ApiError('validation', 'That voice note is too large.', 422);
  return { mediaId: 'voice_' + uid().slice(0, 8), uploadUrl: 'mock://upload', headers: {} };
});
on('POST', '/matches/([^/]+)/read', async ({ params: [id] }) => {
  const u = requireMe(); ownMatch(u, id);
  (db.messages[id] || []).forEach((m) => { if (m.from === 'them') m.read = true; }); save();
  return {};
});
on('DELETE', '/matches/([^/]+)', async ({ params: [id] }) => {
  const u = requireMe(); ownMatch(u, id);
  db.matches = db.matches.filter((m) => m.id !== id);
  for (const message of db.messages[id] || []) if (message.type === 'voice') await removeMockBlob(message.id, 'voice');
  delete db.messages[id]; save();
  return {};
});

// --- calls (fixed 60 seconds) ---
on('POST', '/matches/([^/]+)/calls', async ({ params: [id], body: b }) => {
  const u = requireMe(); ownMatch(u, id);
  if (!['voice', 'video'].includes(b.type)) throw new ApiError('validation', 'Invalid call type.', 422);
  return { callId: 'call_' + uid().slice(0, 8), type: b.type, maxSeconds: CONFIG.LIMITS.CALL_SECONDS, iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
});
on('POST', '/calls/([^/]+)/end', async () => ({}));

// --- data rights, sessions, stories ---
on('GET', '/me/export', async () => {
  const u = requireMe();
  const matches = db.matches.filter((m) => m.meId === u.id);
  return {
    exportedAt: new Date().toISOString(), profile: self(u),
    swipes: db.swipes[u.id] || {}, blocks: db.blocks[u.id] || [],
    messages: matches.flatMap((m) => (db.messages[m.id] || []).filter((x) => x.from === 'me').map(({ type, text, createdAt }) => ({ matchId: m.id, type, text, createdAt }))),
    reports: db.reports.filter((r) => r.by === u.id).map(({ reason, details, createdAt, status }) => ({ reason, details, createdAt, status })),
  };
});
on('GET', '/me/sessions', async () => { requireMe(); return { items: [{ id: 'this', label: 'This device', current: true, lastUsedAt: new Date().toISOString() }] }; });
on('DELETE', '/me/sessions/([^/]+)', async () => { requireMe(); return {}; });
// Only real stories that members agreed to share are ever shown.
on('GET', '/stories', async () => ({ items: [] }));

// --- safety ---
on('POST', '/reports', async ({ body: b }) => {
  const u = requireMe();
  const target = findById(b.userId);
  const reason = cleanText(b.reason, 60);
  const allowed = ['Fake profile or scam', 'Asking for money or gifts', 'Not a single parent or not in Nigeria', 'Harassment or abuse', 'Inappropriate photo or video', 'Looks under 18', 'Other'];
  if (!target || target.id === u.id) throw new ApiError('not_found', 'Profile not found.', 404);
  if (!allowed.includes(reason)) throw new ApiError('validation', 'Choose a valid report reason.', 422);
  const report = {
    id: uid(), by: u.id, userId: target.id, reason, details: cleanText(b.details, 500),
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    status: 'pending', reviewedAt: null, reviewedBy: null, resolution: null,
  };
  db.reports.push(report); save();
  return { ok: true, reportId: report.id, status: report.status };
});
on('GET', '/me/reports', async () => {
  const u = requireMe();
  return {
    items: db.reports.filter((report) => report.by === u.id)
      .map(({ id, reason, createdAt, status, resolution }) => ({ id, reason, createdAt, status, resolution })),
  };
});
on('POST', '/blocks', async ({ body: b }) => {
  const u = requireMe();
  const target = findById(b.userId);
  if (!target || target.id === u.id) throw new ApiError('not_found', 'Profile not found.', 404);
  db.blocks[u.id] = [...new Set([...(db.blocks[u.id] || []), target.id])];
  const removed = db.matches.filter((m) => (m.meId === u.id && m.otherId === target.id) || (m.meId === target.id && m.otherId === u.id));
  for (const m of removed) {
    for (const message of db.messages[m.id] || []) if (message.type === 'voice') await removeMockBlob(message.id, 'voice');
    delete db.messages[m.id];
  }
  db.matches = db.matches.filter((m) => !removed.includes(m));
  save();
  return {};
});
on('DELETE', '/blocks/([^/]+)', async ({ params: [id] }) => {
  const u = requireMe();
  db.blocks[u.id] = (db.blocks[u.id] || []).filter((x) => x !== id); save();
  return {};
});
on('GET', '/blocks', async () => {
  const u = requireMe();
  return { items: (db.blocks[u.id] || []).map(findById).filter(Boolean).map((x) => pub(x)) };
});

// ---- entry point ------------------------------------------------------------------
export async function handle(method, path, { body = {}, query = {} } = {}) {
  await hydrateMockMedia();
  await sleep(120 + Math.random() * 160);
  for (const [m, re, fn] of routes) {
    if (m !== method) continue;
    const mt = path.match(re);
    if (mt) return structuredClone(await fn({ body: body || {}, query: query || {}, params: mt.slice(1).map(decodeURIComponent) }));
  }
  throw new ApiError('not_found', 'Not found.', 404);
}
