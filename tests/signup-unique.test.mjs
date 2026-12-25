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

const { handle } = await import('../src/js/mock-backend.js?signup-unique');
const post = (path, body) => handle('POST', path, { body, query: {} });
const signUp = (email, phone) => post('/auth/register', {
  role: 'mom', firstName: 'Ada', lastName: 'Okoro', email, phone, dob: '1990-01-01', password: 'StrongPass1234!',
  state: 'Lagos', confirmNigerian: true, confirmSingleParent: true, acceptTerms: true,
});
const verify = (r) => post('/auth/otp/verify', { challengeId: r.challengeId, code: r._demoCode });

test('an email or phone number can only be registered once', async () => {
  const first = await signUp('ada@example.test', '08012345678');
  const racing = await signUp('ada@example.test', '08012345678');
  await verify(first);

  // A sign-up started earlier cannot finish afterwards.
  await assert.rejects(verify(racing), { code: 'account_exists' });
  // Same email in another case, or same phone in another format.
  await assert.rejects(signUp(' ADA@Example.test ', '08099999999'), { code: 'account_exists' });
  await assert.rejects(signUp('new@example.test', '+234 801 234 5678'), { code: 'account_exists' });
  // Different details still work.
  assert.ok((await signUp('other@example.test', '08033333333')).challengeId);

  // Repeated probing is throttled.
  for (let i = 0; i < 3; i++) await assert.rejects(signUp('ada@example.test', '08012345678'), { code: 'account_exists' });
  await assert.rejects(signUp('ada@example.test', '08012345678'), { code: 'rate_limited' });
});
