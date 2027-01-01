import { app } from './app.js';
import { config } from './config/index.js';
import { pool } from './db/pool.js';
import { drain } from './services/exports.js';
// Single API instance: jobs left 'processing' by a crash are retried.
await pool.query("UPDATE export_jobs SET status='pending' WHERE status='processing'");
drain().catch((e) => console.error('worker', e.code || e.name));
app.listen(config.port, () => console.log(`Chronis API on :${config.port}`));
