import pg from 'pg';
import { config } from '../config/index.js';
export const pool = new pg.Pool({ connectionString: config.databaseUrl });

export async function tx(fn, mode = '') {
  const c = await pool.connect();
  try {
    await c.query('BEGIN ' + mode);
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally { c.release(); }
}
// Every write to a user's data goes through this: one writer per user at a time,
// so ingest, erase, toggle and memory rebuild cannot interleave.
export const userTx = (userId, fn) => tx(async (c) => {
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [userId]);
  return fn(c);
});
