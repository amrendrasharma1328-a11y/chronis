import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { pool, userTx } from '../db/pool.js';
import { config } from '../config/index.js';
import { check, HttpError } from '../utils/index.js';

const DUMMY = bcrypt.hashSync('not-a-real-password', 12);
function clean({ email, password } = {}) {
  check(typeof email === 'string' && email.length <= 254 && /^[^\s@\0]+@[^\s@\0]+\.[^\s@\0]+$/.test(email.trim()), 'Enter a valid email address');
  check(typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password) <= 72, 'Password must be 8-72 bytes');
  return { email: email.trim().toLowerCase(), password };
}
const session = (u) => ({ email: u.email, token: jwt.sign({ sub: u.id, v: u.token_version }, config.jwtSecret, { algorithm: 'HS256', expiresIn: '1h' }) });

export async function signup(body) {
  const { email, password } = clean(body);
  const { rows } = await pool.query('INSERT INTO users (email, password_hash) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING *', [email, await bcrypt.hash(password, 12)]);
  check(rows.length, 'An account with this email already exists', 409);
  return session(rows[0]);
}
export async function login(body) {
  const { email, password } = clean(body);
  const { rows: [u] } = await pool.query('SELECT * FROM users WHERE email=$1', [email]);
  const ok = await bcrypt.compare(password, u?.password_hash || DUMMY);
  check(u && ok, 'Wrong email or password', 401);
  return session(u);
}
export async function verify(token) {
  let claims;
  try { claims = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }); } catch { throw new HttpError(401, 'Not signed in'); }
  const { rows: [u] } = await pool.query('SELECT id, email FROM users WHERE id=$1 AND token_version=$2', [claims.sub, claims.v]);
  check(u, 'Session ended', 401);
  return u;
}
// Logout revokes every token of this user.
export const logout = (userId) => userTx(userId, (c) => c.query('UPDATE users SET token_version=token_version+1 WHERE id=$1', [userId]));
