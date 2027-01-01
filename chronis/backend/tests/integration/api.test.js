import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { start, stop, req, account, ev, pool, exportsSvc, migrate } from './setup.js';
before(start);
after(stop);

test('migration runner adopts a complete existing schema without migration records', async () => {
  await pool.query('DELETE FROM schema_migrations');
  await migrate();
  const { rows } = await pool.query('SELECT name FROM schema_migrations ORDER BY name');
  assert.deepEqual(rows.map(({ name }) => name), ['001_init.sql', '002_erased_events.sql']);
});

test('auth: validation, bad and revoked tokens, logout', async () => {
  const u = await account();
  assert.equal((await req('POST', '/auth/signup', { body: { email: u.email, password: 'password123' } })).status, 409);
  assert.equal((await req('POST', '/auth/login', { body: { email: u.email, password: 'wrongpass1' } })).status, 401);
  assert.equal((await req('GET', '/overview')).status, 401);
  assert.equal((await req('GET', '/overview', { token: u.token.slice(0, -3) + 'aaa' })).status, 401);
  const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${u.token.split('.')[1]}.`;
  assert.equal((await req('GET', '/overview', { token: none })).status, 401);
  assert.equal((await req('POST', '/auth/logout', { token: u.token })).status, 204);
  assert.equal((await req('GET', '/overview', { token: u.token })).status, 401);
});

test('users cannot see or change each other’s data', async () => {
  const a = await account(), b = await account();
  await a.send([ev('e1', 'I decided on a secret plan')]);
  const id = (await a.overview()).events[0].id;
  const exp = (await req('POST', '/export', { token: a.token })).body;
  await exportsSvc.drain();
  assert.equal((await b.overview()).events.length, 0);
  assert.equal((await req('DELETE', `/events/${id}`, { token: b.token })).status, 404);
  assert.equal((await req('DELETE', `/devices/${a.id}`, { token: b.token })).status, 404);
  assert.equal((await req('POST', `/devices/${a.id}/toggle`, { token: b.token })).status, 404);
  assert.equal((await req('POST', '/events', { token: b.token, body: { deviceId: a.id, text: 'x y', at: new Date().toISOString() } })).status, 404);
  assert.equal((await req('GET', `/export/${exp.id}/download`, { token: b.token })).status, 404);
  assert.equal((await req('POST', '/ask', { token: b.token, body: { question: 'secret plan' } })).body.answer, null);
});

test('idempotent: simultaneous duplicate batches store once; changed content conflicts', async () => {
  const u = await account(), batch = [ev('e1'), ev('e2', 'second', 2)];
  const all = await Promise.all(Array.from({ length: 8 }, () => u.send(batch)));
  assert.ok(all.every((r) => r.status === 200));
  assert.equal(all.reduce((s, r) => s + r.body.accepted.length, 0), 2);
  const clash = await u.send([ev('e3', 'new', 3), ev('e1', 'tampered')]);
  assert.equal(clash.status, 409);
  assert.deepEqual(clash.body.conflicts, ['e1']);
  const s = await u.overview();
  assert.equal(s.events.length, 2);
  assert.ok(!JSON.stringify(s).includes('tampered'));
});

test('late events sort deterministically and complete a repeated memory', async () => {
  const u = await account();
  await u.send([ev('c', 'water the plants', 3, '2026-12-03T10:00:00Z'), ev('b', 'water the plants', 2, '2026-12-02T10:00:00Z')]);
  assert.equal((await u.overview()).memories.length, 0);
  await u.send([ev('a', 'Water the plants!', 1, '2026-12-01T10:00:00Z')]);
  const s = await u.overview();
  assert.deepEqual(s.events.map((e) => e.seq), [1, 2, 3]);
  assert.equal(s.memories[0].sources.length, 3);
  await req('DELETE', `/events/${s.events[0].id}`, { token: u.token });
  assert.equal((await u.overview()).memories.length, 0);
});

test('OFF device, bad secret and erased device are rejected', async () => {
  const u = await account();
  assert.equal((await req('POST', '/ingest', { headers: { ...u.creds, 'x-device-secret': 'wrong' }, body: { events: [ev('e')] } })).status, 401);
  await req('POST', `/devices/${u.id}/state`, { token: u.token, body: { state: 'off' } });
  assert.equal((await u.send([ev('e')])).status, 409);
  await req('DELETE', `/devices/${u.id}`, { token: u.token });
  assert.equal((await u.send([ev('e')])).status, 401);
});

test('concurrent device erase and ingestion leaves nothing behind', async () => {
  for (let i = 0; i < 5; i++) {
    const u = await account();
    const batch = (k) => u.send([ev(`k${k}`, 'I will race', k)]);
    const r = await Promise.all([batch(1), batch(2), req('DELETE', `/devices/${u.id}`, { token: u.token }), batch(3), batch(4)]);
    assert.equal(r[2].status, 204);
    assert.ok([0, 1, 3, 4].every((k) => [200, 401].includes(r[k].status)));
    const s = await u.overview();
    assert.deepEqual([s.events.length, s.memories.length, s.devices.length], [0, 0, 0]);
  }
});

test('malformed and oversized payloads give 4xx', async () => {
  const u = await account();
  assert.equal((await req('POST', '/ingest', { headers: u.creds, raw: '{bad' })).status, 400);
  assert.equal((await req('POST', '/ingest', { headers: u.creds, raw: JSON.stringify({ pad: 'x'.repeat(3e5) }) })).status, 413);
  for (const bad of [ev('e', 'x'.repeat(2001)), ev('e', 'nul\0byte'), ev('e', 'ok', -1), ev('e', 'ok', 1, 'yesterday'), null]) assert.equal((await u.send([bad])).status, 400);
  assert.equal((await u.send(Array.from({ length: 101 }, (_, i) => ev('n' + i)))).status, 400);
  const deployedOrigin = await req('OPTIONS', '/overview', { headers: { origin: 'https://chronis-iota.vercel.app' } });
  assert.equal(deployedOrigin.status, 204);
  assert.equal(deployedOrigin.headers.get('access-control-allow-origin'), 'https://chronis-iota.vercel.app');
  assert.equal((await req('GET', '/overview', { token: u.token, headers: { origin: 'https://evil.test' } })).status, 403);
});

test('audit holds counts only and is append-only; errors do not log content', async (t) => {
  const u = await account(), logs = [];
  t.mock.method(console, 'error', (...a) => logs.push(a.join(' ')));
  await u.send([ev('e', 'I decided TOPSECRET')]);
  await req('POST', '/ingest', { headers: u.creds, raw: '{TOPSECRET' });
  await req('DELETE', `/events/${(await u.overview()).events[0].id}`, { token: u.token });
  const { rows } = await pool.query('SELECT * FROM audit_logs');
  assert.ok(!JSON.stringify(rows).includes('TOPSECRET') && !logs.join().includes('TOPSECRET'));
  await assert.rejects(pool.query('DELETE FROM audit_logs'), /append-only/);
});

test('export: pending to completed, consistent snapshot, own data only', async () => {
  const u = await account(), other = await account();
  await u.send([ev('before', 'inside snapshot')]);
  await other.send([ev('x', 'someone else')]);
  assert.equal((await req('POST', '/export', { token: u.token })).body.status, 'pending');
  await exportsSvc.processNext({ afterSnapshot: async () => {
    assert.equal((await req('GET', '/export', { token: u.token })).body.status, 'processing');
    assert.equal((await u.send([ev('after', 'outside snapshot', 2)])).status, 200);
  } });
  assert.equal((await req('GET', '/export', { token: u.token })).body.status, 'completed');
  const file = (await req('GET', '/export/download', { token: u.token })).body;
  assert.deepEqual(file.events.map((e) => e.payload), ['inside snapshot']);
  assert.ok(!JSON.stringify(file).match(/someone else|secret_hash|password/));
});

test('account erase removes data and sessions', async () => {
  const u = await account();
  await u.send([ev('e')]);
  await req('POST', '/export', { token: u.token });
  await exportsSvc.drain();
  assert.equal((await req('DELETE', '/account', { token: u.token })).status, 204);
  assert.equal((await req('GET', '/overview', { token: u.token })).status, 401);
  assert.equal((await u.send([ev('z')])).status, 401);
});

test('expired token is rejected', async () => {
  const u = await account();
  const { default: jwt } = await import('jsonwebtoken');
  const { sub, v } = jwt.decode(u.token);
  const old = jwt.sign({ sub, v, exp: Math.floor(Date.now() / 1000) - 10 }, process.env.JWT_SECRET);
  assert.equal((await req('GET', '/overview', { token: old })).status, 401);
});

test('a retried manual submit stores one event; another user sees no memories', async () => {
  const u = await account(), other = await account();
  const body = { deviceId: u.id, text: 'I decided to retry safely', at: '2026-12-01T10:00:00Z', eventId: 'web-1' };
  for (let i = 0; i < 2; i++) assert.equal((await req('POST', '/events', { token: u.token, body })).status, 201);
  assert.equal((await u.overview()).events.length, 1);
  assert.equal((await other.overview()).memories.length, 0);
});
