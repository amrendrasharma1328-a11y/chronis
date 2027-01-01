import { pool } from './pool.js';
import * as auth from '../services/auth.js';
import * as devices from '../services/devices.js';
import { addManual } from '../services/ingest.js';

const creds = { email: 'demo@chronis.dev', password: 'chronis123' };
if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed production');
if ((await pool.query('SELECT 1 FROM users WHERE email=$1', [creds.email])).rowCount) console.log('Already seeded');
else {
  await auth.signup(creds);
  const { id } = (await pool.query('SELECT id FROM users WHERE email=$1', [creds.email])).rows[0];
  const { secret } = await devices.register(id, { name: 'Pocket phone', id: 'phone-demo' });
  await devices.setState(id, 'phone-demo', 'on');
  const add = (days, text) => addManual(id, { deviceId: 'phone-demo', text, at: new Date(Date.now() - days * 864e5).toISOString() });
  await add(6, 'I decided to use PostgreSQL for Chronis.');
  await add(1, 'I will finish the README tomorrow.');
  for (const d of [3, 2, 1]) await add(d, 'Morning run completed.');
  console.log(`Seeded ${creds.email} / ${creds.password}\nDevice phone-demo secret (shown once): ${secret}`);
}
await pool.end();
