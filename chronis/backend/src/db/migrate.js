import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { pool, tx } from './pool.js';

const baseTables = [
  'users',
  'devices',
  'device_state_history',
  'events',
  'memories',
  'memory_sources',
  'export_jobs',
  'audit_logs',
];

async function hasLegacyBaseSchema(c) {
  const { rows } = await c.query(
    'SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename = ANY($1::text[])',
    [baseTables],
  );
  if (rows.length !== baseTables.length) return false;

  const { rows: audit } = await c.query(`
    SELECT to_regprocedure('audit_append_only()') IS NOT NULL AS has_function,
      EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgrelid = to_regclass('audit_logs')
          AND tgname = 'audit_immutable'
          AND NOT tgisinternal
      ) AS has_trigger
  `);
  return audit[0].has_function && audit[0].has_trigger;
}

export async function migrate() {
  const dir = new URL('../migrations/', import.meta.url);
  await tx(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(1)');
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
    const hasLegacySchema = await hasLegacyBaseSchema(c);
    const { rows: existingUsers } = await c.query(
      "SELECT to_regclass('users') IS NOT NULL AS present",
    );
    if (existingUsers[0].present && !hasLegacySchema) {
      throw new Error('Found an incomplete untracked schema; refusing to rerun the initial migration');
    }

    for (const name of (await readdir(dir)).sort()) {
      if ((await c.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name])).rowCount) continue;
      if (name === '001_init.sql' && hasLegacySchema) {
        await c.query('INSERT INTO schema_migrations VALUES ($1)', [name]);
        continue;
      }
      if (name === '002_erased_events.sql') {
        const { rows: erasedEvents } = await c.query(
          "SELECT to_regclass('erased_events') IS NOT NULL AS present",
        );
        if (erasedEvents[0].present) {
          await c.query('INSERT INTO schema_migrations VALUES ($1)', [name]);
          continue;
        }
      }
      await c.query(await readFile(new URL(name, dir), 'utf8'));
      await c.query('INSERT INTO schema_migrations VALUES ($1)', [name]);
    }
  });
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) { await migrate(); await pool.end(); }
