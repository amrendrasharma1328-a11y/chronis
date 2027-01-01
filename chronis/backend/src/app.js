import express from 'express';
import { router } from './routes/index.js';
import { cors, errors } from './middleware/index.js';
export const app = express();
app.disable('x-powered-by');
app.use(cors, express.json({ limit: '256kb' }), router);
app.use((req, res) => res.status(404).json({ message: 'Not found' }));
app.use(errors);
