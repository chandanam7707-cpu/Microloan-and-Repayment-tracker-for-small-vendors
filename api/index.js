// Vercel serverless entry: the whole Express API runs as one function (see vercel.json rewrites).
import { openDb, defaultUrl, isEphemeral } from '../server/db.js';
import { createApp } from '../server/app.js';
import { seedDemo } from '../server/seed.js';

// Created once per warm instance. Without TURSO_DATABASE_URL the DB lives in /tmp and resets,
// so seed the demo vendor to keep the demo login working.
const ready = openDb().then(async (db) => {
  if (isEphemeral(defaultUrl())) await seedDemo(db);
  return db;
});

export default createApp(ready);
