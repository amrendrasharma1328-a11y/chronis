import { randomUUID } from 'node:crypto';
import { pool, userTx } from '../db/pool.js';
import { check, HttpError, parseEvent } from '../utils/index.js';
import { lockedDevice, secretMatches } from './devices.js';
import { rebuild } from './memory.js';

const same = (a, b) => a.payload === b.text && a.captured_at.toISOString() === b.capturedAt && Number(a.sequence_number) === b.sequence;

async function store(c, userId, device, events) {
  const result = { accepted: [], duplicates: [], erased: [] }, conflicts = [];
  for (const e of events) {
    const gone = await c.query('SELECT 1 FROM erased_events WHERE device_id=$1 AND external_event_id=$2', [device.id, e.eventId]);
    if (gone.rowCount) { result.erased.push(e.eventId); continue; }
    const ins = await c.query(
      `INSERT INTO events (user_id, device_id, external_event_id, captured_at, payload, sequence_number)
       VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (device_id, external_event_id) DO NOTHING`,
      [userId, device.id, e.eventId, e.capturedAt, e.text, e.sequence]);
    if (ins.rowCount) { result.accepted.push(e.eventId); continue; }
    const { rows: [old] } = await c.query('SELECT * FROM events WHERE device_id=$1 AND external_event_id=$2', [device.id, e.eventId]);
    (same(old, e) ? result.duplicates : conflicts).push(e.eventId);
  }
  // All or nothing: throwing rolls the whole batch back and the stored original stays.
  if (conflicts.length) throw new HttpError(409, 'Event ID already used with different content', { conflicts });
  if (result.accepted.length) await rebuild(c, userId);
  return result;
}

export async function ingest(identifier, secret, body) {
  const denied = () => new HttpError(401, 'Invalid device credentials');
  if (typeof identifier !== 'string' || typeof secret !== 'string' || !/^[\w-]{4,40}$/.test(identifier)) throw denied();
  const { rows: [owner] } = await pool.query('SELECT user_id FROM devices WHERE identifier=$1 AND erased_at IS NULL', [identifier]);
  if (!owner) throw denied();
  return userTx(owner.user_id, async (c) => {
    // Re-read under the lock: the device may have been erased while we waited.
    const d = await lockedDevice(c, owner.user_id, identifier);
    if (!d || !secretMatches(secret, d.secret_hash)) throw denied();
    check(d.state === 'on', 'Device is OFF', 409);
    check(Array.isArray(body?.events) && body.events.length >= 1 && body.events.length <= 100, 'Send 1-100 events');
    return store(c, owner.user_id, d, body.events.map(parseEvent));
  });
}

// Events typed into the web UI, authorised by the user's session.
export const addManual = (userId, { deviceId, text, at, eventId = randomUUID() } = {}) => userTx(userId, async (c) => {
  const d = await lockedDevice(c, userId, String(deviceId));
  check(d, 'Device not found', 404);
  check(d.state === 'on', 'Turn this device on before adding events', 409);
  const { rows: [{ next }] } = await c.query('SELECT COALESCE(MAX(sequence_number),0)+1 AS next FROM events WHERE device_id=$1', [d.id]);
  // A retried submit carries the same eventId and must keep its original sequence number.
  const { rows: [old] } = await c.query('SELECT sequence_number FROM events WHERE device_id=$1 AND external_event_id=$2', [d.id, String(eventId)]);
  const e = parseEvent({ eventId, capturedAt: at, text, sequence: Number(old?.sequence_number ?? next) });
  return store(c, userId, d, [e]);
});
