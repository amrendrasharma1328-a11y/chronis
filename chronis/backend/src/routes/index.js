import { Router } from 'express';
import { auth } from '../middleware/index.js';
import * as c from '../controllers/index.js';

export const router = Router();
router.get('/health', (req, res) => res.json({ ok: true }));
router.post('/auth/signup', c.signup);
router.post('/auth/login', c.login);
router.post('/ingest', c.ingestBatch); // device credentials, not a user session
router.use(auth);
router.post('/auth/logout', c.logout);
router.get('/overview', c.overview);
router.post('/devices', c.addDevice);
router.post('/devices/:id/toggle', c.setState);
router.post('/devices/:id/state', c.setState);
router.delete('/devices/:id', c.removeDevice);
router.post('/events', c.addEvent);
router.post('/events/erase', c.eraseEvents);
router.delete('/events/:id', c.eraseEvent);
router.post('/ask', c.ask);
router.post('/export', c.startExport);
router.get('/export', c.exportStatus);
router.get('/export/download', c.download);
router.get('/export/:id', c.exportStatus);
router.get('/export/:id/download', c.download);
router.delete('/account', c.eraseAccount);
