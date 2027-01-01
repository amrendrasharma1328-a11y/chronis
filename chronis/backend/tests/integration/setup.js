process.env.DATABASE_URL ||= 'postgresql://postgres@localhost/chronis_test?host=/tmp/pg';
process.env.JWT_SECRET ||= 'test-secret-'.repeat(4);
process.env.EXPORT_DIR = '/tmp/chronis-test-exports';
process.env.EXPORT_AUTO = 'false';
if (!new URL(process.env.DATABASE_URL).pathname.endsWith('_test')) throw new Error('Tests wipe the database; use one ending in _test');
const { app } = await import('../../src/app.js');
export const { pool } = await import('../../src/db/pool.js');
export const exportsSvc = await import('../../src/services/exports.js');
export const { migrate } = await import('../../src/db/migrate.js');

let server, base, n = 0;
export async function start() {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await migrate();
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;
}
export const stop = async () => { server.close(); await pool.end(); };
export async function req(method, path, { token, body, raw, headers = {} } = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...headers }, body: raw ?? (body && JSON.stringify(body)) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
}
export async function account() {
  const email = `u${++n}@test.dev`;
  const { body: { token } } = await req('POST', '/auth/signup', { body: { email, password: 'password123' } });
  const id = `dev-${n}-abc`;
  const { body: { secret } } = await req('POST', '/devices', { token, body: { name: 'd', id } });
  await req('POST', `/devices/${id}/state`, { token, body: { state: 'on' } });
  const creds = { 'x-device-id': id, 'x-device-secret': secret };
  const send = (events) => req('POST', '/ingest', { headers: creds, body: { events } });
  const overview = async () => (await req('GET', '/overview', { token })).body;
  return { email, token, id, creds, send, overview };
}
export const ev = (eventId, text = 'I will test this', sequence = 1, capturedAt = '2026-12-01T10:00:00Z') => ({ eventId, text, sequence, capturedAt });
