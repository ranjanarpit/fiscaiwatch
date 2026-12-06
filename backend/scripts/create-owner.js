'use strict';
/**
 * Usage:  npm run create-owner
 * Creates (or resets) the site owner login. Reads OWNER_EMAIL and OWNER_PASSWORD from backend/.env
 * or from the terminal. The owner never appears in People and can only reset credentials.
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const connectDB = require('../src/config/db');
const { User } = require('../src/models');
const { passwordError } = require('../src/utils/validators');

(async () => {
  const email = String(process.env.OWNER_EMAIL || '').trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('Set OWNER_EMAIL to a valid email address in backend/.env (or in the terminal).');
    process.exit(1);
  }
  if (!password) {
    console.error('Set OWNER_PASSWORD in backend/.env (or in the terminal).');
    process.exit(1);
  }
  if (passwordError(password)) {
    console.error(passwordError(password));
    process.exit(1);
  }
  await connectDB(process.env.MONGODB_URI);
  const passwordHash = await bcrypt.hash(password, 10);
  const existing = await User.findOne({ role: 'owner' });
  if (existing) {
    existing.email = email;
    existing.passwordHash = passwordHash;
    existing.active = true;
    existing.passwordChangedAt = new Date();
    await existing.save();
    console.log('Owner account updated.');
  } else {
    await User.create({ name: 'Site owner', email, role: 'owner', passwordHash, passwordChangedAt: new Date() });
    console.log('Owner account created.');
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});