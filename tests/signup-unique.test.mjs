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
const verify = (challengeId, code) => post('/auth/otp/verify', { challengeId, code });

test('one account per email and phone, without revealing who is registered', async () => {
  const first = await signUp('ada@example.test', '08012345678');
  const racing = await signUp('ada@example.test', '08012345678');
  await verify(first.challengeId, first._demoCode);
  await assert.rejects(verify(racing.challengeId, racing._demoCode), { code: 'signup_failed' });

  for (const [email, phone] of [[' ADA@Example.test ', '08099999999'], ['new@example.test', '+234 801 234 5678']]) {
    const again = await signUp(email, phone);
    assert.ok(again.challengeId);
    assert.equal(again._demoCode, undefined);
    await assert.rejects(verify(again.challengeId, '123456'), { code: 'invalid_code', message: 'Incorrect code. 4 attempts left.' });
    assert.equal((await post('/auth/otp/resend', { challengeId: again.challengeId }))._demoCode, undefined);
  }

  await assert.rejects(async () => { for (let i = 0; i < 12; i++) await signUp('ada@example.test', '08012345678'); }, { code: 'rate_limited' });
});
