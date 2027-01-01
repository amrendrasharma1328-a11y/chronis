import { randomBytes, timingSafeEqual } from 'node:crypto';
import { userTx } from '../db/pool.js';
import { check, sha256 } from '../utils/index.js';

export async function lockedDevice(c, userId, identifier) {
  const { rows: [d] } = await c.query(
    `SELECT d.*, (SELECT state FROM device_state_history h WHERE h.device_id=d.id ORDER BY h.id DESC LIMIT 1) AS state
     FROM devices d WHERE user_id=$1 AND identifier=$2 AND erased_at IS NULL FOR UPDATE`, [userId, identifier]);
  return d;
}
export async function register(userId, { name, id } = {}) {
  check(typeof name === 'string' && name.trim() && name.length <= 80 && !name.includes('\0'), 'Name the device (up to 80 characters)');
  check(typeof id === 'string' && /^[\w-]{4,40}$/.test(id), 'Identifier must be 4-40 letters, numbers, - or _');
  const secret = 'sk_' + randomBytes(32).toString('base64url');
  return userTx(userId, async (c) => {
    // Secrets are 256-bit random, so a fast hash is enough (bcrypt is for guessable passwords).
    const { rows } = await c.query('INSERT INTO devices (user_id, identifier, name, secret_hash) VALUES ($1,$2,$3,$4) ON CONFLICT (identifier) DO NOTHING RETURNING id', [userId, id, name.trim(), sha256(secret)]);
    check(rows.length, 'That identifier is not available', 409);
    await c.query("INSERT INTO device_state_history (device_id, state) VALUES ($1,'off')", [rows[0].id]);
    return { id, secret };
  });
}
export const setState = (userId, identifier, state) => userTx(userId, async (c) => {
  const d = await lockedDevice(c, userId, identifier);
  check(d, 'Device not found', 404);
  const next = state ?? (d.state === 'on' ? 'off' : 'on');
  check(next === 'on' || next === 'off', "state must be 'on' or 'off'");
  await c.query('INSERT INTO device_state_history (device_id, state) VALUES ($1,$2)', [d.id, next]);
  return { id: identifier, state: next };
});
export const secretMatches = (secret, hash) => timingSafeEqual(Buffer.from(sha256(secret)), Buffer.from(hash));
