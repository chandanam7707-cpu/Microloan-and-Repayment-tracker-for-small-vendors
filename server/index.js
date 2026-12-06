import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { openDb } from './db.js';
import { createApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const db = await openDb();
const app = createApp(db);

// Serve the built React client if present (single-process deployment).
const dist = path.join(here, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API listening on http://localhost:${port} (db: ${db.url.replace(/authToken=.*/, '')})`));
