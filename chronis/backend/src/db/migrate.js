import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { pool, tx } from './pool.js';

export async function migrate() {
  const dir = new URL('../migrations/', import.meta.url);
  await tx(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(1)');
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
    for (const name of (await readdir(dir)).sort()) {
      if ((await c.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name])).rowCount) continue;
      await c.query(await readFile(new URL(name, dir), 'utf8'));
      await c.query('INSERT INTO schema_migrations VALUES ($1)', [name]);
    }
  });
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) { await migrate(); await pool.end(); }
