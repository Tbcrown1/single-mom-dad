import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

class MemoryStorage {
  #data = new Map();
  getItem(key) { return this.#data.has(key) ? this.#data.get(key) : null; }
  setItem(key, value) { this.#data.set(String(key), String(value)); }
  removeItem(key) { this.#data.delete(String(key)); }
  clear() { this.#data.clear(); }
}

globalThis.crypto ||= webcrypto;
globalThis.localStorage = new MemoryStorage();
globalThis.sessionStorage = new MemoryStorage();

const { handle } = await import('../src/js/mock-backend.js?integration-test');

const request = (method, path, body = {}, query = {}) => handle(method, path, { body, query });

async function register({ role, firstName, lastName, email, phone }) {
  const r = await request('POST', '/auth/register', {
    role, firstName, lastName, email, phone, dob: '1990-01-01', password: 'StrongPass1234!',
    state: 'Lagos', city: 'Lagos', confirmNigerian: true, confirmSingleParent: true, acceptTerms: true,
  });
  assert.ok(r.challengeId);
  const verified = await request('POST', '/auth/otp/verify', {
    challengeId: r.challengeId, code: r._demoCode, trustDevice: true,
  });
  assert.ok(verified.user.id);
  await request('PATCH', '/me', { bio: 'I am a caring parent looking for a genuine relationship.', onboarded: true });
  return verified.user;
}

test('mock backend enforces discovery photo gate and mutual block/report rules', async () => {
  localStorage.clear();
  sessionStorage.clear();

  const mom = await register({
    role: 'mom', firstName: 'Ada', lastName: 'Okoro',
    email: 'ada@example.test', phone: '+2348012345678',
  });
  const dad = await register({
    role: 'dad', firstName: 'Chidi', lastName: 'Nwosu',
    email: 'chidi@example.test', phone: '+2348098765432',
  });

  // A completed profile without an approved photo must not be discoverable.
  sessionStorage.setItem('smd_mock_uid', dad.id);
  let found = await request('GET', '/discover');
  assert.equal(found.items.some((p) => p.id === mom.id), false);

  // Once a photo upload is completed, the profile becomes discoverable.
  sessionStorage.setItem('smd_mock_uid', mom.id);
  const upload = await request('POST', '/me/media/uploads', {
    mime: 'image/jpeg', size: 1024, kind: 'image',
  });
  await request('POST', `/me/media/${upload.mediaId}/complete`, {
    previewUrl: 'https://cdn.example.test/profile.jpg',
  });
  sessionStorage.setItem('smd_mock_uid', dad.id);
  const dadUpload = await request('POST', '/me/media/uploads', {
    mime: 'image/jpeg', size: 1024, kind: 'image',
  });
  await request('POST', `/me/media/${dadUpload.mediaId}/complete`, {
    previewUrl: 'https://cdn.example.test/dad-profile.jpg',
  });
  found = await request('GET', '/discover');
  assert.equal(found.items.some((p) => p.id === mom.id), true);

  // Blocking hides the other person in both directions; unblocking restores visibility.
  await request('POST', '/blocks', { userId: mom.id });
  found = await request('GET', '/discover');
  assert.equal(found.items.some((p) => p.id === mom.id), false);
  sessionStorage.setItem('smd_mock_uid', mom.id);
  found = await request('GET', '/discover');
  assert.equal(found.items.some((p) => p.id === dad.id), false);
  sessionStorage.setItem('smd_mock_uid', dad.id);
  await request('DELETE', `/blocks/${mom.id}`);
  found = await request('GET', '/discover');
  assert.equal(found.items.some((p) => p.id === mom.id), true);

  // Mutual likes between two registered accounts create one shared match for both.
  sessionStorage.setItem('smd_mock_uid', mom.id);
  const firstLike = await request('POST', '/swipes', { userId: dad.id, action: 'like' });
  assert.equal(firstLike.matched, false);
  sessionStorage.setItem('smd_mock_uid', dad.id);
  const mutualLike = await request('POST', '/swipes', { userId: mom.id, action: 'like' });
  assert.equal(mutualLike.matched, true);
  const matchId = mutualLike.match.id;
  let chats = await request('GET', '/matches');
  assert.equal(chats.items.some((item) => item.id === matchId), true);
  sessionStorage.setItem('smd_mock_uid', mom.id);
  chats = await request('GET', '/matches');
  assert.equal(chats.items.some((item) => item.id === matchId), true);

  // Repeating a message with the same clientId is idempotent.
  sessionStorage.setItem('smd_mock_uid', dad.id);
  const sent = await request('POST', `/matches/${matchId}/messages`, { type: 'text', text: 'Hello there', clientId: 'retry-safe-message-1' });
  const retried = await request('POST', `/matches/${matchId}/messages`, { type: 'text', text: 'Hello there', clientId: 'retry-safe-message-1' });
  assert.equal(retried.message.id, sent.message.id);
  const messages = await request('GET', `/matches/${matchId}/messages`);
  assert.equal(messages.items.filter((item) => item.id === sent.message.id).length, 1);

  // Unmatching removes the conversation for both users.
  await request('DELETE', `/matches/${matchId}`);
  sessionStorage.setItem('smd_mock_uid', mom.id);
  chats = await request('GET', '/matches');
  assert.equal(chats.items.some((item) => item.id === matchId), false);

  sessionStorage.setItem('smd_mock_uid', mom.id);
  await assert.rejects(
    request('POST', '/swipes', { userId: dad.id, action: 'like' }),
    (error) => error.code === 'conflict',
  );
  sessionStorage.setItem('smd_mock_uid', dad.id);
  await assert.rejects(
    request('POST', '/blocks', { userId: dad.id }),
    (error) => error.code === 'not_found',
  );
  await assert.rejects(
    request('POST', '/reports', { userId: dad.id, reason: 'Other' }),
    (error) => error.code === 'not_found',
  );
  await assert.rejects(
    request('POST', '/reports', { userId: mom.id, reason: 'Not a valid reason' }),
    (error) => error.code === 'validation',
  );
  const report = await request('POST', '/reports', {
    userId: mom.id, reason: 'Fake profile or scam', details: 'Integration test report',
  });
  assert.equal(report.ok, true);
  assert.ok(report.reportId);
  assert.equal(report.status, 'pending');
  let myReports = await request('GET', '/me/reports');
  assert.equal(myReports.items.some((item) => item.id === report.reportId && item.status === 'pending'), true);
  sessionStorage.setItem('smd_mock_uid', dad.id);
  myReports = await request('GET', '/me/reports');
  assert.equal(myReports.items.some((item) => item.id === report.reportId), false);
  sessionStorage.setItem('smd_mock_uid', mom.id);

  // Account deletion revokes the current mock session and removes linked records.
  await request('POST', '/blocks', { userId: mom.id });
  await request('DELETE', '/me', { password: 'StrongPass1234!' });
  await assert.rejects(request('GET', '/me'), (error) => error.code === 'unauthorized');
  sessionStorage.setItem('smd_mock_uid', mom.id);
  const remainingBlocks = await request('GET', '/blocks');
  assert.equal(remainingBlocks.items.some((item) => item.id === dad.id), false);
  const remainingProfiles = await request('GET', '/discover');
  assert.equal(remainingProfiles.items.some((item) => item.id === dad.id), false);

  // Deleted credentials can be registered again, proving the user record is gone.
  const recreated = await request('POST', '/auth/register', {
    role: 'dad', firstName: 'Chidi', lastName: 'Nwosu', email: 'chidi@example.test',
    phone: '+2348098765432', dob: '1990-01-01', password: 'StrongPass1234!',
    state: 'Lagos', city: 'Lagos', confirmNigerian: true, confirmSingleParent: true, acceptTerms: true,
  });
  assert.ok(recreated.challengeId);
});
