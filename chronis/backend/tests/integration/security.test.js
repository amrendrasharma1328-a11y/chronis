import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { start, stop, req, account, ev, pool, exportsSvc } from './setup.js';
before(start);
after(stop);

test('FIX 1: a replayed batch cannot bring back an erased event', async () => {
  const u = await account(), batch = [ev('e1', 'erase me')];
  await u.send(batch);
  await req('DELETE', `/events/${(await u.overview()).events[0].id}`, { token: u.token });
  const replay = await u.send(batch);
  assert.equal((await u.overview()).events.length, 0);
  assert.deepEqual(replay.body.erased, ['e1']);
});

test('FIX 2: exports containing erased data are destroyed', async () => {
  const u = await account();
  await u.send([ev('e1', 'erase me')]);
  await req('POST', '/export', { token: u.token });
  await exportsSvc.drain();
  const { rows: [{ file_path }] } = await pool.query('SELECT file_path FROM export_jobs');
  await req('DELETE', `/events/${(await u.overview()).events[0].id}`, { token: u.token });
  assert.equal((await req('GET', '/export/download', { token: u.token })).status, 409);
  await assert.rejects(access(file_path));
});

test('FIX 2: an export running during an erase is discarded', async () => {
  const u = await account();
  await u.send([ev('e1', 'erase me')]);
  await req('POST', '/export', { token: u.token });
  await exportsSvc.processNext({ afterSnapshot: async () => {
    await req('DELETE', `/events/${(await u.overview()).events[0].id}`, { token: u.token });
  } });
  assert.equal((await req('GET', '/export', { token: u.token })).body.status, 'failed');
});
