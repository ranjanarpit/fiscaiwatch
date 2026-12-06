'use strict';
const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');

const app = express();
app.set('trust proxy', 1); // behind Render / Azure / AWS load balancers

app.use(helmet({ contentSecurityPolicy: false }));
const origins = (process.env.CLIENT_URL || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: origins.length ? origins : true }));
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('tiny'));

const dbUp = () => mongoose.connection.readyState === 1;
app.get('/api/health', (req, res) => res.json({ status: 'ok', db: dbUp() ? 'up' : 'connecting', time: new Date().toISOString() }));

// Until MongoDB is connected, answer with a clear, retryable error instead of hanging or failing oddly.
app.use('/api', (req, res, next) => {
  if (dbUp()) return next();
  res.status(503).json({ message: 'The server is still connecting to the database. Try again in a few seconds.' });
});

app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many login attempts, try again later' } }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/budgets', require('./routes/budgets'));
app.use('/api/expenditures', require('./routes/expenditures'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/owner', require('./routes/owner'));
app.use('/api', require('./routes/admin')); // departments, users, settings, audit-logs

app.use('/api', (req, res) => res.status(404).json({ message: 'Endpoint not found' }));

// Serve the compiled Angular app when present (single-service deployment)
const dist = path.join(__dirname, '..', '..', 'frontend', 'dist', 'budget-monitor', 'browser');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// Central error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError') {
    return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join('; ') });
  }
  if (err.code === 11000) return res.status(409).json({ message: 'A record with the same unique value already exists' });
  if (err.name === 'CastError') return res.status(400).json({ message: 'Invalid value supplied' });
  console.error(err);
  res.status(500).json({ message: 'Internal server error' });
});

module.exports = app;