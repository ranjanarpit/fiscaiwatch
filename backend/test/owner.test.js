'use strict';
/** Site owner: hidden, credentials-only, and a reset signs the user out. No database needed. */
process.env.JWT_SECRET = 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// Keep these tests independent of the real helpers (which talk to the audit collection).
const helpersPath = require.resolve('../src/utils/helpers');
const audits = [];
require.cache[helpersPath] = {
  id: helpersPath,
  filename: helpersPath,
  loaded: true,
  exports: {
    wrap: (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next),
    isId: (v) => /^[0-9a-f]{24}$/i.test(String(v)),
    audit: async (...args) => audits.push(args.slice(1)),
  },
};

const { User } = require('../src/models');
const { authenticate } = require('../src/middleware/auth');
const ownerRouter = require('../src/routes/owner');

const id = (n) => String(n).padStart(24, '0');
const dept = { _id: id(900), name: 'Ministry of Defence', code: 'MOD' };
const mk = (n, role, email, extra = {}) => ({ _id: id(n), name: `User ${n}`, email, role, active: true, department: role === 'department_head' ? dept : null, passwordHash: 'old', save: async function () { return this; }, ...extra });
const db = [mk(1, 'owner', 'owner@private.example'), mk(2, 'admin', 'admin@fiscaiwatch.gov.in'), mk(3, 'department_head', 'mod.head@fiscaiwatch.gov.in')];

User.findById = (uid) => ({ populate: async () => db.find((u) => u._id === String(uid)) || null });
User.find = (filter) => {
  const rows = db.filter((u) => !filter.role || filter.role.$ne !== u.role).map(({ passwordHash, save, ...rest }) => rest);
  const chain = { populate: () => chain, sort: () => chain, lean: async () => rows };
  return chain;
};

const token = (uid, role, iat) => jwt.sign({ sub: id(uid), role, ...(iat ? { iat } : {}) }, process.env.JWT_SECRET);
const app = express();
app.use(express.json());
app.use('/api/owner', ownerRouter);
app.get('/api/anything', authenticate, (req, res) => res.json({ ok: true }));
app.use((err, req, res, next) => res.status(500).json({ message: String(err.message) }));

let server, base;
test.before(async () => {
  await new Promise((r) => (server = app.listen(0, r)));
  base = `http://localhost:${server.address().port}`;
});
test.after(() => server.close());

const call = (path, { method = 'GET', tok, body } = {}) =>
  fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });

test('the owner is refused on every normal route', async () => {
  assert.equal((await call('/api/anything', { tok: token(1, 'owner') })).status, 403);
  assert.equal((await call('/api/anything', { tok: token(2, 'admin') })).status, 200);
});

test('owner routes need the owner: others get a plain 404, no token gets 401', async () => {
  assert.equal((await call('/api/owner/users')).status, 401);
  assert.equal((await call('/api/owner/users', { tok: token(2, 'admin') })).status, 404);
  assert.equal((await call('/api/owner/users', { tok: token(3, 'department_head') })).status, 404);
});

test('the owner lists every account except itself, without password hashes', async () => {
  const res = await call('/api/owner/users', { tok: token(1, 'owner') });
  assert.equal(res.status, 200);
  const rows = await res.json();
  assert.deepEqual(rows.map((r) => r.role).sort(), ['admin', 'department_head']);
  assert.ok(rows.every((r) => !('passwordHash' in r)));
});

test('the owner resets the admin password; the old session is signed out', async () => {
  const before = Math.floor(Date.now() / 1000) - 60;
  const oldAdminToken = token(2, 'admin', before);
  assert.equal((await call('/api/anything', { tok: oldAdminToken })).status, 200);
  const res = await call(`/api/owner/users/${id(2)}/credentials`, { method: 'PUT', tok: token(1, 'owner'), body: { password: 'Newpass@123' } });
  assert.equal(res.status, 200);
  const admin = db.find((u) => u.role === 'admin');
  assert.ok(await bcrypt.compare('Newpass@123', admin.passwordHash));
  assert.ok(admin.passwordChangedAt instanceof Date);
  assert.equal((await call('/api/anything', { tok: oldAdminToken })).status, 401);
  assert.equal(audits.at(-1)[1], 'Credentials');
});

test('the same email and password rules apply to the owner', async () => {
  const put = (uid, body) => call(`/api/owner/users/${id(uid)}/credentials`, { method: 'PUT', tok: token(1, 'owner'), body });
  assert.equal((await put(2, { password: 'weak' })).status, 400);
  assert.equal((await put(2, { email: 'admin@gmail.com' })).status, 400);
  assert.equal((await put(3, { email: 'rly.head@fiscaiwatch.gov.in' })).status, 400);
  assert.equal((await put(3, { email: 'mod.head@fiscaiwatch.gov.in', password: 'Xyz@123' })).status, 200);
  assert.equal((await put(2, {})).status, 400);
});

test('the owner account itself cannot be targeted through the reset route', async () => {
  const res = await call(`/api/owner/users/${id(1)}/credentials`, { method: 'PUT', tok: token(1, 'owner'), body: { password: 'Xyz@123' } });
  assert.equal(res.status, 404);
});