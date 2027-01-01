import { config } from '../config/index.js';
import { verify } from '../services/auth.js';
import { HttpError } from '../utils/index.js';

export function cors(req, res, next) {
  const { origin } = req.headers;
  // Also the CSRF guard: browsers send Origin on cross-origin writes.
  if (origin && !config.origins.has(origin)) return next(new HttpError(403, 'Origin not allowed'));
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
  if (origin) res.set({ 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, DELETE', Vary: 'Origin' });
  return req.method === 'OPTIONS' ? res.sendStatus(204) : next();
}
export async function auth(req, res, next) {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] || req.headers.cookie?.match(/(?:^|;\s*)chronis_token=([^;]+)/)?.[1];
  if (!token) throw new HttpError(401, 'Not signed in');
  req.user = await verify(token);
  next();
}
// eslint-disable-next-line no-unused-vars
export function errors(err, req, res, next) {
  const fk = err.code === '23503';
  const status = err.status || (fk ? 401 : 500);
  // Log no bodies, headers or error messages: database messages can quote user data.
  if (status >= 500) console.error(req.method, req.route?.path, err.code || err.name);
  const message = status >= 500 ? 'Something went wrong' : err.type === 'entity.too.large' ? 'Payload too large' : err.type === 'entity.parse.failed' ? 'Malformed JSON' : fk ? 'Session ended' : err.message;
  res.status(status).json({ message, ...err.details });
}
