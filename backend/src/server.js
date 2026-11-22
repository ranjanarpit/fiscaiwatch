'use strict';
require('dotenv').config();
const connectDB = require('./config/db');
const app = require('./app');
const { runMonitoring } = require('./services/monitoring');

const PORT = process.env.PORT || 5000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET is not set. Copy .env.example to .env and fill it in.');
    process.exit(1);
  }
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set. Add it to backend/.env.');
    process.exit(1);
  }

  // for Opening the port straight away. While the database is still connecting, the API answers
  // with a clear 503 (see app.js) instead of the connection being refused.
  app.listen(PORT, () => console.log(`API listening on :${PORT}`));

  // Connect in the background and keep retrying, so a slow or briefly unreachable
  // database does not kill the server.
  for (let attempt = 1; ; attempt++) {
    try {
      await connectDB(process.env.MONGODB_URI);
      break;
    } catch (e) {
      console.error(`MongoDB connection failed (attempt ${attempt}): ${e.message}`);
      await sleep(Math.min(3000 * attempt, 15000));
    }
  }

  // Re-evaluate every active budget once an hour so time-based rules (under-utilization,
  // inactivity) fire even when nobody records a transaction.
  setInterval(() => runMonitoring().catch((e) => console.error('monitoring failed', e.message)), 60 * 60 * 1000);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});