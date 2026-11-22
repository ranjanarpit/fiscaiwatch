'use strict';
const router = require('express').Router();
const { Alert } = require('../models');
const { authenticate, authorize, departmentScope } = require('../middleware/auth');
const { runMonitoring } = require('../services/monitoring');
const { wrap, isId, audit, parsePaging } = require('../utils/helpers');

router.use(authenticate);

router.get(
  '/',
  wrap(async (req, res) => {
    const { page, limit, skip } = parsePaging(req.query);
    const filter = { ...departmentScope(req.user) };
    ['status', 'type', 'severity'].forEach((k) => {
      if (req.query[k]) filter[k] = req.query[k];
    });
    if (req.query.department && req.user.role !== 'department_head' && isId(req.query.department)) filter.department = req.query.department;
    const [items, total] = await Promise.all([
      Alert.find(filter)
        .populate('department', 'name code')
        .populate('budget', 'scheme financialYear')
        .sort('-timestamp')
        .skip(skip)
        .limit(limit)
        .lean(),
      Alert.countDocuments(filter),
    ]);
    res.json({ items, total, page, limit });
  })
);

async function transition(req, res, status) {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
  const alert = await Alert.findOne({ _id: req.params.id, ...departmentScope(req.user) });
  if (!alert) return res.status(404).json({ message: 'Alert not found' });
  const before = { status: alert.status };
  alert.status = status;
  if (status === 'acknowledged') {
    alert.acknowledgedAt = alert.acknowledgedAt || new Date();
    alert.acknowledgedBy = req.user._id;
  } else {
    alert.resolvedAt = new Date();
    alert.acknowledgedAt = alert.acknowledgedAt || new Date();
    alert.acknowledgedBy = alert.acknowledgedBy || req.user._id;
  }
  await alert.save();
  await audit(req, 'UPDATE', 'Alert', alert._id, before, { status });
  res.json(alert);
}

router.patch('/:id/acknowledge', wrap((req, res) => transition(req, res, 'acknowledged')));
router.patch('/:id/resolve', authorize('admin', 'finance_officer'), wrap((req, res) => transition(req, res, 'resolved')));

router.post(
  '/run',
  authorize('admin', 'finance_officer'),
  wrap(async (req, res) => {
    const result = await runMonitoring();
    await audit(req, 'RUN', 'Monitoring', null, null, result);
    res.json(result);
  })
);

module.exports = router;
