// Drives the real UI against a running backend (:3000) and frontend (:5173).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import pack from '@sparticuz/chromium';

const APP = 'http://localhost:5173', API = 'http://localhost:3000';
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH }
  : { executablePath: await pack.executablePath(), args: pack.args });
const page = await (await browser.newContext({ timezoneId: 'Asia/Kolkata', acceptDownloads: true })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// Failed HTTP responses are logged by the browser itself; this script provokes some on purpose.
page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));

const btn = (name) => page.getByRole('button', { name, exact: true });
const nav = (name) => page.locator('aside').getByRole('link', { name }).click();
const see = (text) => page.getByText(text).first().waitFor();
const step = (s) => console.log('PASS', s);
const email = `demo${Date.now()}@test.dev`, password = 'password123';
const signIn = async (label) => {
  await page.getByLabel('Email').fill(email);
  await page.locator('input[autocomplete$=password]').fill(password);
  await btn(label).click();
  await see('Welcome back');
};

await page.goto(APP + '/events'); await page.waitForURL('**/login'); step('private route redirects');
await btn('Log in').click(); await see('Enter a valid email address.'); step('login validation');
await page.goto(APP + '/signup'); await signIn('Sign up'); step('signup');
await btn('Log out').click(); await see('You are logged out.'); await signIn('Log in'); step('logout and login');

await nav('Devices');
await page.getByLabel('Device name').fill('Demo phone');
const device = `demo-${Date.now()}`;
await page.getByLabel('Unique identifier').fill(device);
await btn('Register device').click();
const secret = await page.locator('.notice code').innerText(); step('register device');
await btn('Turn on').click(); await see('Demo phone is now on.'); step('device on');

await nav('Events');
const add = async (text, daysAgo) => {
  await page.locator('select').selectOption(device);
  await page.getByLabel('Event text').fill(text);
  const d = new Date(Date.now() - daysAgo * 864e5 + 5.5 * 36e5);
  await page.getByLabel('Captured at').fill(d.toISOString().slice(0, 16));
  await btn('Add event').click();
  await page.locator('.item', { hasText: text }).first().waitFor();
  await page.waitForFunction(() => document.querySelector('textarea').value === '');
};
await add('I decided to use PostgreSQL.', 4);
for (const d of [3, 2, 1]) await add('Morning run done', d);
step('add events');

const capturedAt = new Date().toISOString(); // a retry must send identical content
const ingest = (id) => fetch(API + '/ingest', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-device-id': device, 'x-device-secret': secret },
  body: JSON.stringify({ events: [{ eventId: id, capturedAt, text: 'I will prepare the demo.', sequence: 100 }] }) });
assert.deepEqual((await (await ingest('d1')).json()).accepted, ['d1']);
assert.deepEqual((await (await ingest('d1')).json()).duplicates, ['d1']);
step('device ingestion is idempotent');
await nav('Overview'); await see('I will prepare the demo.'); step('dashboard shows device events');
await nav('Devices'); await btn('Turn off').click(); await see('Demo phone is now off.');
assert.equal((await ingest('d2')).status, 409); step('OFF device rejected');
await nav('Events');
await page.locator('select').selectOption(device);
await page.getByLabel('Event text').fill('should fail');
await btn('Add event').click(); await see('Turn this device on before adding events'); step('UI shows API error');

await nav('Memories'); await see('Repeated on 3 days'); step('memory types and repeated rule');
await nav('Ask Chronis');
const ask = async (q) => { await page.getByLabel('Your question').fill(q); await btn('Ask').click(); };
await ask('Where is my passport?'); await see('No supported answer'); step('no-answer state');
await ask('What did I decide?'); await page.getByRole('link', { name: /^event / }).first().click();
await see('Event detail'); await see('Device event ID'); step('citation opens event');
await nav('Ask Chronis'); await ask('What did I decide?'); await page.getByRole('link', { name: /^memory / }).first().click();
await see('Memory detail'); step('citation opens memory');

await nav('Privacy & Settings');
await btn('Start export').click(); await page.locator('.tag.ready').waitFor();
const [file] = await Promise.all([page.waitForEvent('download'), btn('Download export').click()]);
const data = JSON.parse(await readFile(await file.path(), 'utf8'));
assert.equal(data.events.length, 5); step('export downloaded with 5 events');

await nav('Events');
await page.locator('.item', { hasText: 'Morning run done' }).first().getByRole('button', { name: 'Delete' }).click();
await page.locator('dialog button.danger').click(); await see('Event deleted and memories updated.');
await nav('Memories'); await see('I decided to use PostgreSQL');
assert.equal(await page.getByText('Repeated on').count(), 0); step('delete event updates memories');
await nav('Privacy & Settings'); await see('no longer available'); step('old export destroyed (security fix)');
await page.locator('.check input').first().check();
await page.getByRole('button', { name: /^Erase selected/ }).click();
await page.locator('dialog button.danger').click(); await see('Selected events erased.'); step('erase selected events');

await page.setViewportSize({ width: 360, height: 740 });
for (const path of ['/', '/devices', '/events', '/memories', '/ask', '/settings', '/nope']) {
  await page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  await page.locator('main h1').waitFor();
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(extra <= 0, `${path} overflows by ${extra}px`);
}
step('no horizontal overflow at 360px; unknown route redirects');
await btn('Menu').click(); await page.keyboard.press('Escape'); await page.locator('aside.open').waitFor({ state: 'detached' });
await btn('Menu').focus(); await page.keyboard.press('Enter'); await page.locator('aside.open').waitFor(); step('keyboard menu open and close');
await nav('Devices'); await page.screenshot({ path: 'mobile.png' });
await page.setViewportSize({ width: 1280, height: 800 });
await page.screenshot({ path: 'desktop.png' });

await page.context().clearCookies(); await nav('Events'); await see('Your session ended'); step('expired/missing session returns to login');
await signIn('Log in'); await nav('Privacy & Settings');
await btn('Erase account').click();
await page.getByLabel('Type ERASE to confirm').fill('ERASE');
await page.locator('dialog button.danger').click(); await see('Your account and data were erased.');
assert.equal((await ingest('d3')).status, 401); step('account erased; device rejected');
assert.deepEqual(errors, []); step('no uncaught or console errors');
await browser.close();
