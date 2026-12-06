'use strict';
/** Admin-only: users, departments, thresholds, audit log. */
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { User, Department, Budget, Setting, AuditLog, ROLES } = require('../models');
const { authenticate, authorize } = require('../middleware/auth');
const { DEFAULT_THRESHOLDS } = require('../services/detection');
const { getThresholds } = require('../services/monitoring');
const { wrap, isId, audit, pick, parsePaging } = require('../utils/helpers');
const { emailError, passwordError } = require('../utils/validators');

// ---------- Departments (readable by everyone signed in) ----------
router.get(
  '/departments',
  authenticate,
  wrap(async (req, res) => {
    res.json(await Department.find().sort('name').lean());
  })
);

router.post(
  '/departments',
  authenticate,
  authorize('admin'),
  wrap(async (req, res) => {
    const dept = await Department.create(pick(req.body, ['name', 'code', 'description']));
    await audit(req, 'CREATE', 'Department', dept._id, null, dept);
    res.status(201).json(dept);
  })
);

router.put(
  '/departments/:id',
  authenticate,
  authorize('admin'),
  wrap(async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const before = await Department.findById(req.params.id).lean();
    if (!before) return res.status(404).json({ message: 'Department not found' });
    const dept = await Department.findByIdAndUpdate(req.params.id, pick(req.body, ['name', 'code', 'description']), {
      new: true,
      runValidators: true,
    });
    await audit(req, 'UPDATE', 'Department', dept._id, before, dept);
    res.json(dept);
  })
);

router.delete(
  '/departments/:id',
  authenticate,
  authorize('admin'),
  wrap(async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const [nb, nu] = await Promise.all([Budget.countDocuments({ department: req.params.id }), User.countDocuments({ department: req.params.id })]);
    if (nb || nu) return res.status(409).json({ message: `This department still has ${nb} budget(s) and ${nu} user(s). Delete or reassign them first, then delete the department.` });
    const dept = await Department.findByIdAndDelete(req.params.id);
    if (!dept) return res.status(404).json({ message: 'Department not found' });
    await audit(req, 'DELETE', 'Department', dept._id, dept, null);
    res.json({ message: 'Deleted' });
  })
);

// ---------- Users ----------
router.get(
  '/users',
  authenticate,
  authorize('admin'),
  wrap(async (req, res) => {
    res.json(await User.find({ role: { $ne: 'owner' } }).populate('department', 'name code').sort('name').lean());
  })
);

router.post(
  '/users',
  authenticate,
  authorize('admin'),
  wrap(async (req, res) => {
    const { password } = req.body || {};
    if (!ROLES.includes(req.body.role)) return res.status(400).json({ message: 'Invalid role' });
    const dept = req.body.role === 'department_head' && isId(req.body.department) ? await Department.findById(req.body.department).lean() : null;
    const badEmail = emailError(req.body.email, req.body.role, dept);
    if (badEmail) return res.status(400).json({ message: badEmail });
    const badPw = passwordError(password);
    if (badPw) return res.status(400).json({ message: badPw });
    const user = await User.create({
      ...pick(req.body, ['name', 'email', 'role', 'department', 'active']),
      passwordHash: await bcrypt.hash(String(password), 10),
    });
    await audit(req, 'CREATE', 'User', user._id, null, { name: user.name, email: user.email, role: user.role });
    res.status(201).json(await User.findById(user._id).populate('department', 'name code'));
  })
);

router.put(
  '/users/:id',
  authenticate,
  authorize('admin'),
  wrap(async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const user = await User.findById(req.params.id);
    if (!user || user.role === 'owner') return res.status(404).json({ message: 'User not found' });
    const before = { name: user.name, role: user.role, department: user.department, active: user.active };
    if (String(user._id) === String(req.user._id) && (req.body.active === false || (req.body.role && req.body.role !== 'admin'))) {
      return res.status(400).json({ message: 'You cannot disable or demote your own account' });
    }
    const next = { ...pick(req.body, ['name', 'email', 'role', 'department', 'active']) };
    if (next.role && !ROLES.includes(next.role)) return res.status(400).json({ message: 'Invalid role' });
    const role = next.role || user.role;
    const deptId = next.department !== undefined ? next.department : user.department;
    const dept = role === 'department_head' && isId(deptId) ? await Department.findById(deptId).lean() : null;
    const badEmail = emailError(next.email !== undefined ? next.email : user.email, role, dept);
    if (badEmail) return res.status(400).json({ message: badEmail });
    Object.assign(user, next);
    if (req.body.password) {
      const badPw = passwordError(req.body.password);
      if (badPw) return res.status(400).json({ message: badPw });
      user.passwordHash = await bcrypt.hash(String(req.body.password), 10);
      user.passwordChangedAt = new Date();
    }
    await user.save();
    await audit(req, 'UPDATE', 'User', user._id, before, { name: user.name, role: user.role, department: user.department, active: user.active });
    res.json(await User.findById(user._id).populate('department', 'name code'));
  })
);

// ---------- Threshold rules ----------
// [min, max, wholeNumberOnly, label]
const THRESHOLD_LIMITS = {
  underUtilizationSpentPct: [0, 100, false, 'The under-utilization spent level'],
  underUtilizationTimePct: [0, 100, false, 'The under-utilization time level'],
  overspendWarningPct: [0, 200, false, 'The overspending warning level'],
  overspendCriticalPct: [0, 500, false, 'The overspending critical level'],
  paceDeviationPoints: [0, 100, false, 'The spending pace limit'],
  spikeZScore: [0, 20, false, 'The spike limit'],
  spikeMinHistory: [1, 1000, true, 'The spike history count'],
  spikeMonthlyMultiple: [1, 100, false, 'The monthly spike multiple'],
  inactivityDays: [1, 3650, true, 'The inactivity period'],
};
router.get(
  '/settings/thresholds',
  authenticate,
  wrap(async (req, res) => {
    res.json({ thresholds: await getThresholds(), defaults: DEFAULT_THRESHOLDS });
  })
);

router.put(
  '/settings/thresholds',
  authenticate,
  authorize('admin'),
  wrap(async (req, res) => {
    const incoming = pick(req.body || {}, Object.keys(DEFAULT_THRESHOLDS));
    for (const [k, v] of Object.entries(incoming)) {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return res.status(400).json({ message: `Invalid value for ${k}. Enter a number that is not negative.` });
      const lim = THRESHOLD_LIMITS[k];
      if (lim && (v < lim[0] || v > lim[1] || (lim[2] && !Number.isInteger(v)))) {
        return res.status(400).json({ message: `${lim[3]} must be ${lim[2] ? 'a whole number ' : ''}between ${lim[0]} and ${lim[1]}.` });
      }
    }
    const before = await getThresholds();
    const value = { ...before, ...incoming };
    if (value.overspendWarningPct > value.overspendCriticalPct) {
      return res.status(400).json({ message: 'The overspending warning level cannot be higher than the critical level.' });
    }
    await Setting.findOneAndUpdate({ key: 'thresholds' }, { value }, { upsert: true });
    await audit(req, 'UPDATE', 'Thresholds', 'thresholds', before, value);
    res.json({ thresholds: value });
  })
);

// ---------- Audit log ----------
router.get(
  '/audit-logs',
  authenticate,
  authorize('admin'),
  wrap(async (req, res) => {
    const { page, limit, skip } = parsePaging(req.query, 25);
    const filter = {};
    if (req.query.entity) filter.entity = req.query.entity;
    if (req.query.action) filter.action = req.query.action;
    const [items, total] = await Promise.all([
      AuditLog.find(filter).sort('-timestamp').skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(filter),
    ]);
    res.json({ items, total, page, limit });
  })
);

module.exports = router;