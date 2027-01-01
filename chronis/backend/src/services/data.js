import { pool, tx } from '../db/pool.js';
import { ORDER } from './memory.js';

export async function load(c, userId) {
  const q = async (sql) => (await c.query(sql, [userId])).rows;
  return {
    devices: await q(`SELECT identifier AS id, name, created_at,
        COALESCE((SELECT state='on' FROM device_state_history h WHERE h.device_id=d.id ORDER BY h.id DESC LIMIT 1), false) AS "on",
        (SELECT changed_at FROM device_state_history h WHERE h.device_id=d.id ORDER BY h.id DESC LIMIT 1) AS "changedAt"
      FROM devices d WHERE user_id=$1 AND erased_at IS NULL ORDER BY created_at, id`),
    events: await q(`SELECT id, user_id, device_id, external_event_id, captured_at, payload, sequence_number, created_at FROM events WHERE user_id=$1 ORDER BY ${ORDER}`),
    memories: await q(`SELECT m.id, m.content, m.memory_type, m.created_at, m.updated_at, array_agg(s.event_id ORDER BY s.event_id) AS sources
      FROM memories m JOIN memory_sources s ON s.memory_id=m.id WHERE m.user_id=$1 GROUP BY m.id ORDER BY m.created_at, m.id`),
  };
}
// One REPEATABLE READ transaction, so the three lists always agree with each other.
export const snapshot = (userId) => tx((c) => load(c, userId), 'ISOLATION LEVEL REPEATABLE READ READ ONLY');

export async function overview(userId) {
  const s = await snapshot(userId);
  const ids = new Map((await pool.query('SELECT id, identifier FROM devices WHERE user_id=$1', [userId])).rows.map((d) => [d.id, d.identifier]));
  return {
    devices: s.devices,
    events: s.events.map((e) => ({ id: e.id, eventId: e.external_event_id, seq: Number(e.sequence_number), deviceId: ids.get(e.device_id), at: e.captured_at, text: e.payload })),
    memories: s.memories.map((m) => ({ id: m.id, at: m.created_at, content: m.content, type: m.memory_type, sources: m.sources })),
  };
}
