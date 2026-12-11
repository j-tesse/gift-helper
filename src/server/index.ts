import { config, HOME } from './config.js'; // must load first: crashes on missing/invalid config
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { login, logout, requireAuth } from './auth.js';
import { adminRouter, errorHandler, publicRouter } from './routes.js';

const app = express();
app.set('trust proxy', true); // behind nginx / cloudflared
app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));

app.use('/api/public', publicRouter);
app.post('/api/login', login);
app.post('/api/logout', logout);
app.use('/api', requireAuth, adminRouter);
app.use('/api', (_req, res) => res.status(404).json({ error: 'not found' }));

const clientDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client');
const indexHtml = path.join(clientDir, 'index.html');
app.use(express.static(clientDir, { index: false }));
app.use((req, res, next) => {
  if (req.method !== 'GET') return next();
  if (!fs.existsSync(indexHtml)) return res.status(404).send('client not built (npm run build)');
  res.sendFile(indexHtml);
});
app.use(errorHandler);

app.listen(config.port, config.bindAddress, () => {
  console.log(`gift-helper listening on ${config.bindAddress}:${config.port} (home: ${HOME})`);
});
