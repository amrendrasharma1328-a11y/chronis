import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { pool, tx, userTx } from '../db/pool.js';
import { config } from '../config/index.js';
import { check, isUuid } from '../utils/index.js';
import { load } from './data.js';

const view = (j) => j && ({ id: j.id, status: j.status, createdAt: j.created_at, completedAt: j.completed_at });
export const create = (userId) => userTx(userId, async (c) => {
  const open = await c.query("SELECT * FROM export_jobs WHERE user_id=$1 AND status IN ('pending','processing')", [userId]);
  return view(open.rows[0] || (await c.query('INSERT INTO export_jobs (user_id) VALUES ($1) RETURNING *', [userId])).rows[0]);
});
export async function get(userId, id) {
  check(!id || isUuid(id), 'Export not found', 404);
  const { rows: [j] } = await pool.query('SELECT * FROM export_jobs WHERE user_id=$1 AND ($2::uuid IS NULL OR id=$2) ORDER BY created_at DESC LIMIT 1', [userId, id || null]);
  check(!id || j, 'Export not found', 404);
  return j;
}
export const status = async (userId, id) => view(await get(userId, id)) || null;
export async function read(userId, id) {
  const j = await get(userId, id);
  check(j?.status === 'completed', 'Export is not ready', 409);
  return readFile(j.file_path, 'utf8');
}

export async function processNext({ afterSnapshot } = {}) {
  const { rows: [job] } = await pool.query(`UPDATE export_jobs SET status='processing' WHERE id =
    (SELECT id FROM export_jobs WHERE status='pending' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`);
  if (!job) return false;
  const file = path.join(config.exportDir, `${job.id}.json`);
  try {
    const data = await tx(async (c) => {
      const { rows: [{ at }] } = await c.query('SELECT now() AS at');
      const s = await load(c, job.user_id);
      await afterSnapshot?.();
      const q = async (sql) => (await c.query(sql, [job.user_id])).rows;
      return { snapshotAt: at, ...s,
        deviceStateHistory: await q('SELECT d.identifier, h.state, h.changed_at FROM device_state_history h JOIN devices d ON d.id=h.device_id WHERE d.user_id=$1 ORDER BY h.id'),
        auditLogs: await q('SELECT action, event_count, memory_count, device_count, created_at FROM audit_logs WHERE user_id=$1 ORDER BY id') };
    }, 'ISOLATION LEVEL REPEATABLE READ');
    await mkdir(config.exportDir, { recursive: true });
    await writeFile(file, JSON.stringify(data), { mode: 0o600 });
    const done = await pool.query("UPDATE export_jobs SET status='completed', file_path=$2, completed_at=now() WHERE id=$1 AND status='processing'", [job.id, file]);
    if (!done.rowCount) await rm(file, { force: true });
  } catch (e) {
    console.error('export failed', job.id, e.code || e.name);
    await rm(file, { force: true });
    await pool.query("UPDATE export_jobs SET status='failed' WHERE id=$1", [job.id]);
  }
  return true;
}
export async function drain() { while (await processNext()); }
