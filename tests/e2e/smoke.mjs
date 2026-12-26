// Browser smoke test of the built app in demo mode. Run: npm run test:e2e
// SHOTS=/some/dir saves screenshots.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const PORT = 8091;
const base = `http://localhost:${PORT}/`;
const shots = process.env.SHOTS;
const server = spawn(process.execPath, [fileURLToPath(new URL('../../scripts/serve.mjs', import.meta.url)), String(PORT)], { stdio: 'ignore' });
const browser = await chromium.launch();
const errors = [];
let step = 'start';

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
  page.setDefaultTimeout(12_000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = async (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
  const top = page.locator('.swipe-card:not(.is-next)');
  await new Promise((r) => setTimeout(r, 800));

  step = 'seed an account in the demo backend';
  await page.goto(base);
  await page.evaluate(() => {
    const u = { id: 'user_e2e', role: 'mom', firstName: 'Ada', lastName: 'Obi', email: 'ada@example.test', phone: '+2348012345678', dob: '1990-01-01', state: 'Lagos', city: 'Ikeja', kids: 1, interests: ['Cooking', 'Faith'], bio: 'A caring mum looking for a genuine partner.', intent: 'Marriage', onboarded: true, media: [], createdAt: new Date().toISOString(), settings: { discovery: { show: 'opposite', minAge: 18, maxAge: 70, state: '' }, paused: false, notifications: { matches: true, messages: true, calls: false }, privacy: { hideLastActive: false, blurPhotos: true, hideArea: true, privateMode: false } } };
    localStorage.setItem('smd_mock_db_v1', JSON.stringify({ v: 1, users: [u], swipes: {}, matches: [], messages: {}, blocks: {}, reports: [], trusted: {}, challenges: {} }));
    localStorage.setItem('smd_mock_uid', u.id);
  });

  step = 'online members lead the deck';
  await page.goto(`${base}#/discover`);
  await page.reload();
  await top.waitFor();
  assert.equal((await top.locator('.presence').innerText()).trim(), 'Online');
  await shot('1-discover');

  step = 'undo a pass';
  const first = await top.locator('h2').innerText();
  await page.getByRole('button', { name: 'Pass', exact: true }).click();
  await page.waitForTimeout(600);
  assert.notEqual(await top.locator('h2').innerText(), first);
  await page.getByRole('button', { name: 'Undo last pass' }).click();
  await page.waitForTimeout(600);
  assert.equal(await top.locator('h2').innerText(), first);

  step = 'daily picks';
  await page.getByRole('tab', { name: 'For today' }).click();
  await top.locator('h2').waitFor();
  await shot('2-today');

  step = 'likes you, match, icebreaker, scam warning';
  await page.getByRole('tab', { name: 'Likes you' }).click();
  await page.locator('.like-tile').first().waitFor();
  await shot('3-likes');
  await page.locator('.like-tile').first().click();
  await page.locator('.modal').getByRole('button', { name: 'Like', exact: true }).click();
  await page.getByRole('button', { name: 'Say hello' }).click();
  await page.locator('.idea').first().click();
  await page.getByRole('button', { name: 'Send message' }).click();
  await page.locator('.bubble:not(.me)').first().waitFor();
  await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('smd_mock_db_v1'));
    const id = db.matches[0].id;
    db.messages[id] = [...Array.from({ length: 40 }, (_, i) => ({ id: `old_${i}`, matchId: id, from: 'me', type: 'text', text: `note ${i}`, createdAt: new Date(Date.now() - (60 - i) * 1000).toISOString(), status: 'read' })),
      { id: 'scam_1', matchId: id, from: 'them', type: 'text', text: 'Please send me money, my account number is 0123456789', createdAt: new Date().toISOString() }];
    localStorage.setItem('smd_mock_db_v1', JSON.stringify(db));
  });
  await page.reload();
  await page.locator('.scam-warning').waitFor();
  await shot('4-chat');

  step = 'older messages load on request';
  const before = await page.locator('.bubble').count();
  assert.equal(before, 30);
  await page.getByRole('button', { name: 'Load earlier messages' }).click();
  await page.waitForTimeout(600);
  assert.equal(await page.locator('.bubble').count(), 41);

  step = 'offline banner';
  await page.context().setOffline(true);
  await page.locator('.offline-banner').waitFor();
  await page.context().setOffline(false);
  await page.locator('.offline-banner').waitFor({ state: 'detached' });

  step = 'other screens';
  for (const [path, title] of [['date-plan', 'Safe first date'], ['stories', 'Success stories'], ['settings', 'Settings'], ['profile', 'Ada, '], ['guidelines', 'Community guidelines'], ['child-safety', 'Child safety standards']]) {
    await page.goto(`${base}#/${path}`);
    await page.getByRole('heading', { level: 1, name: new RegExp(`^${title}`) }).waitFor();
    await shot(`5-${path}`);
  }

  step = 'language';
  await page.goto(`${base}#/settings`);
  await page.getByRole('combobox', { name: 'Language' }).selectOption('yo');
  await page.getByRole('heading', { level: 1, name: 'Settings' }).waitFor();
  await page.goto(`${base}#/discover`);
  await page.getByRole('heading', { level: 1, name: 'Ṣàwárí' }).waitFor();
  await shot('6-yoruba');

  step = 'works offline after the first visit';
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.context().setOffline(true);
  await page.reload();
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.context().setOffline(false);

  assert.deepEqual(errors, []);
  console.log('Browser smoke test passed.');
} catch (e) {
  console.error(`FAILED at: ${step}\n${e.message}\nPage errors: ${errors.join(' | ')}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
