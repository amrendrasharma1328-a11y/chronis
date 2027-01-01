import { rm } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config/index.js';
import { userTx } from '../db/pool.js';
import { check, isUuid } from '../utils/index.js';
import { lockedDevice } from './devices.js';
import { rebuild } from './memory.js';

// Any existing or in-progress export may hold what is being erased.
async function purgeExports(c, userId) {
  const { rows } = await c.query("UPDATE export_jobs SET status='failed', file_path=NULL WHERE user_id=$1 RETURNING id", [userId]);
  await Promise.all(rows.map((j) => rm(path.join(config.exportDir, `${j.id}.json`), { force: true })));
}
const count = async (c, userId, table) => Number((await c.query(`SELECT count(*) FROM ${table} WHERE user_id=$1`, [userId])).rows[0].count);
const audit = (c, userId, action, e, m, d) => c.query('INSERT INTO audit_logs (user_id, action, event_count, memory_count, device_count) VALUES ($1,$2,$3,$4,$5)', [userId, action, e, m, d]);

export const eraseEvents = (userId, ids) => userTx(userId, async (c) => {
  check(Array.isArray(ids) && ids.length >= 1 && ids.length <= 500 && ids.every((i) => typeof i === 'string' && isUuid(i)), 'Send 1-500 event ids');
  const before = await count(c, userId, 'memories');
  await c.query('INSERT INTO erased_events SELECT device_id, external_event_id FROM events WHERE user_id=$1 AND id = ANY($2::uuid[]) ON CONFLICT DO NOTHING', [userId, ids]);
  const { rowCount } = await c.query('DELETE FROM events WHERE user_id=$1 AND id = ANY($2::uuid[])', [userId, ids]);
  check(rowCount, 'Event not found', 404);
  await rebuild(c, userId);
  await purgeExports(c, userId);
  const removed = Math.max(0, before - (await count(c, userId, 'memories')));
  await audit(c, userId, 'erase_events', rowCount, removed, 0);
  return { events: rowCount, memories: removed };
});

export const eraseDevice = (userId, identifier) => userTx(userId, async (c) => {
  const d = await lockedDevice(c, userId, identifier);
  check(d, 'Device not found', 404);
  const before = await count(c, userId, 'memories');
  const { rowCount } = await c.query('DELETE FROM events WHERE device_id=$1 AND user_id=$2', [d.id, userId]);
  await c.query('DELETE FROM device_state_history WHERE device_id=$1', [d.id]);
  // Tombstone keeps the identifier reserved; name and secret are removed.
  await c.query('UPDATE devices SET erased_at=now(), secret_hash=NULL, name=NULL WHERE id=$1', [d.id]);
  await rebuild(c, userId);
  await purgeExports(c, userId);
  await audit(c, userId, 'erase_device', rowCount, Math.max(0, before - (await count(c, userId, 'memories'))), 1);
});

export const eraseAccount = (userId) => userTx(userId, async (c) => {
  await audit(c, userId, 'erase_account', await count(c, userId, 'events'), await count(c, userId, 'memories'), await count(c, userId, 'devices'));
  await purgeExports(c, userId);
  await c.query('DELETE FROM users WHERE id=$1', [userId]);
});
