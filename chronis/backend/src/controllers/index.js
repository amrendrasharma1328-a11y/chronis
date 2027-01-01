import { config } from '../config/index.js';
import * as auth from '../services/auth.js';
import * as devices from '../services/devices.js';
import * as ingest from '../services/ingest.js';
import * as data from '../services/data.js';
import * as privacy from '../services/privacy.js';
import * as exports from '../services/exports.js';
import { answer } from '../services/ask.js';

const cookie = { httpOnly: true, sameSite: 'strict', secure: config.secureCookie, path: '/' };
const signIn = (res, { token, email }, status = 200) => res.cookie('chronis_token', token, { ...cookie, maxAge: 36e5 }).status(status).json({ email, token });
const kick = () => { if (config.exportAuto) setImmediate(() => exports.drain().catch((e) => console.error('worker', e.code || e.name))); };

export const signup = async (req, res) => signIn(res, await auth.signup(req.body), 201);
export const login = async (req, res) => signIn(res, await auth.login(req.body));
export const logout = async (req, res) => { await auth.logout(req.user.id); res.clearCookie('chronis_token', cookie).sendStatus(204); };
export const overview = async (req, res) => res.json({ email: req.user.email, ...await data.overview(req.user.id) });
export const addDevice = async (req, res) => res.status(201).json(await devices.register(req.user.id, req.body));
export const setState = async (req, res) => res.json(await devices.setState(req.user.id, req.params.id, req.body?.state));
export const removeDevice = async (req, res) => { await privacy.eraseDevice(req.user.id, req.params.id); res.sendStatus(204); };
export const ingestBatch = async (req, res) => res.json(await ingest.ingest(req.get('x-device-id'), req.get('x-device-secret'), req.body));
export const addEvent = async (req, res) => res.status(201).json(await ingest.addManual(req.user.id, req.body));
export const eraseEvent = async (req, res) => res.json(await privacy.eraseEvents(req.user.id, [req.params.id]));
export const eraseEvents = async (req, res) => res.json(await privacy.eraseEvents(req.user.id, req.body?.ids));
export const ask = async (req, res) => {
  const s = await data.snapshot(req.user.id);
  res.json(answer(req.body?.question, s.events, s.memories));
};
export const startExport = async (req, res) => { const job = await exports.create(req.user.id); kick(); res.status(202).json(job); };
export const exportStatus = async (req, res) => res.json(await exports.status(req.user.id, req.params.id));
export const download = async (req, res) => res.attachment('chronis-export.json').type('json').send(await exports.read(req.user.id, req.params.id));
export const eraseAccount = async (req, res) => { await privacy.eraseAccount(req.user.id); res.clearCookie('chronis_token', cookie).sendStatus(204); };
