import test from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  #data = new Map();
  getItem(key) { return this.#data.has(key) ? this.#data.get(key) : null; }
  setItem(key, value) { this.#data.set(String(key), String(value)); }
  removeItem(key) { this.#data.delete(String(key)); }
}
globalThis.localStorage = new MemoryStorage();
globalThis.sessionStorage = new MemoryStorage();

const { handle } = await import('../src/js/mock-backend.js?privacy');
const call = (method, path, body = {}) => handle(method, path, { body, query: {} });
const CLEAR = 'data:image/jpeg;base64,CLEAR';
const BLUR = 'data:image/jpeg;base64,BLUR';

async function join(role, email, phone) {
  const r = await call('POST', '/auth/register', {
    role, firstName: 'Ada', lastName: 'Okoro', email, phone, dob: '1990-01-01', password: 'StrongPass1234!', state: 'Lagos', city: 'Ikeja',
    incomeRange: 'Above ₦1,000,000', confirmNigerian: true, confirmSingleParent: true, acceptTerms: true,
  });
  const { user } = await call('POST', '/auth/otp/verify', { challengeId: r.challengeId, code: r._demoCode });
  await call('PATCH', '/me', { bio: 'A caring parent looking for a genuine relationship.', onboarded: true });
  const up = await call('POST', '/me/media/uploads', { mime: 'image/jpeg', size: 1024 });
  await call('POST', `/me/media/${up.mediaId}/complete`, { previewUrl: CLEAR, blurUrl: BLUR });
  return user;
}
const as = (u) => sessionStorage.setItem('smd_mock_uid', u.id);
const find = async (id) => (await call('GET', '/discover')).items.find((p) => p.id === id);

test('blurred photos, private mode, hidden area and private details', async () => {
  const mom = await join('mom', 'mom@example.test', '08011111111');
  const dad = await join('dad', 'dad@example.test', '08022222222');

  as(dad);
  const seen = await find(mom.id);
  assert.equal(seen.photoUrl, BLUR);
  assert.equal(seen.city, '');
  assert.ok(!JSON.stringify(seen).includes('CLEAR'));
  for (const key of ['email', 'phone', 'lastName', 'dob', 'incomeRange']) assert.equal(seen[key], undefined, key);

  as(mom);
  const own = (await call('GET', '/me')).user;
  assert.equal(own.photoUrl, CLEAR);
  assert.equal(own.city, 'Ikeja');
  assert.equal(own.incomeRange, 'Above ₦1,000,000');
  await call('PATCH', '/me/settings', { privacy: { privateMode: true } });

  as(dad);
  assert.equal(await find(mom.id), undefined);
  await assert.rejects(call('POST', '/swipes', { userId: mom.id, action: 'like' }), { code: 'not_found' });

  as(mom);
  await call('POST', '/swipes', { userId: dad.id, action: 'like' });
  as(dad);
  assert.ok(await find(mom.id));
  const { match } = await call('POST', '/swipes', { userId: mom.id, action: 'like' });
  assert.equal(match.user.photoUrl, CLEAR);
});
