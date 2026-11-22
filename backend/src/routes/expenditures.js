// 'use strict';
// const path = require('path');
// const fs = require('fs');
// const router = require('express').Router();
// const multer = require('multer');
// const { Budget, Expenditure, CATEGORIES } = require('../models');
// const { authenticate, authorize, departmentScope } = require('../middleware/auth');
// const { monitorBudget } = require('../services/monitoring');
// const { wrap, isId, audit, parsePaging } = require('../utils/helpers');

// const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
// fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// const ALLOWED = new Set(['.pdf', '.png', '.jpg', '.jpeg']);
// const upload = multer({
//   storage: multer.diskStorage({
//     destination: UPLOAD_DIR,
//     filename: (req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname).toLowerCase()}`),
//   }),
//   limits: { fileSize: 5 * 1024 * 1024 },
//   fileFilter: (req, file, cb) => cb(ALLOWED.has(path.extname(file.originalname).toLowerCase()) ? null : new Error('Only PDF, PNG or JPG files are allowed'), ALLOWED.has(path.extname(file.originalname).toLowerCase())),
// });

// const maybeUpload = (req, res, next) =>
//   upload.single('document')(req, res, (err) => (err ? res.status(400).json({ message: err.message }) : next()));

// router.use(authenticate);

// router.get(
//   '/',
//   wrap(async (req, res) => {
//     const { page, limit, skip } = parsePaging(req.query);
//     const filter = { ...departmentScope(req.user) };
//     const q = req.query;
//     if (q.budget && isId(q.budget)) filter.budget = q.budget;
//     if (q.department && req.user.role !== 'department_head' && isId(q.department)) filter.department = q.department;
//     if (q.category) filter.category = q.category;
//     if (q.from || q.to) {
//       filter.date = {};
//       if (q.from) filter.date.$gte = new Date(q.from);
//       if (q.to) filter.date.$lte = new Date(q.to);
//     }
//     if (q.search) {
//       const rx = new RegExp(String(q.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
//       filter.$or = [{ description: rx }, { documentRef: rx }];
//     }
//     const [items, total] = await Promise.all([
//       Expenditure.find(filter)
//         .populate('department', 'name code')
//         .populate({ path: 'budget', select: 'scheme financialYear' })
//         .populate('recordedBy', 'name')
//         .sort('-date')
//         .skip(skip)
//         .limit(limit)
//         .lean(),
//       Expenditure.countDocuments(filter),
//     ]);
//     res.json({ items, total, page, limit, categories: CATEGORIES });
//   })
// );

// router.post(
//   '/',
//   authorize('department_head'),
//   maybeUpload,
//   wrap(async (req, res) => {
//     const { budget: budgetId, amount, category, date, description, documentRef } = req.body;
//     if (!isId(budgetId)) return res.status(400).json({ message: 'A valid budget is required' });
//     const budget = await Budget.findById(budgetId);
//     if (!budget) return res.status(404).json({ message: 'Budget not found' });
//     if (String(budget.department) !== String(req.user.department._id)) {
//       return res.status(403).json({ message: 'You can only record expenditure against your own department budgets' });
//     }
//     if (budget.status !== 'active') return res.status(400).json({ message: 'This budget is closed' });
//     const amt = Number(amount);
//     if (!Number.isFinite(amt) || amt <= 0) return res.status(400).json({ message: 'Amount must be a positive number' });
//     const when = new Date(date);
//     if (Number.isNaN(when.getTime())) return res.status(400).json({ message: 'A valid date is required' });
//     if (when > new Date()) return res.status(400).json({ message: 'Expenditure date cannot be in the future' });
//     if (when < budget.startDate || when > budget.endDate) {
//       return res.status(400).json({ message: 'Expenditure date falls outside the budget period' });
//     }
//     const exp = await Expenditure.create({
//       budget: budget._id,
//       department: budget.department,
//       amount: Math.round(amt * 100) / 100,
//       category,
//       date: when,
//       description,
//       documentRef,
//       documentPath: req.file ? req.file.filename : undefined,
//       recordedBy: req.user._id,
//     });
//     await audit(req, 'CREATE', 'Expenditure', exp._id, null, exp);
//     const result = await monitorBudget(budget);
//     res.status(201).json({ expenditure: exp, utilization: result.summary, alertsTriggered: result.findings.map((f) => f.type) });
//   })
// );

// router.delete(
//   '/:id',
//   authorize('admin'),
//   wrap(async (req, res) => {
//     if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
//     const exp = await Expenditure.findByIdAndDelete(req.params.id);
//     if (!exp) return res.status(404).json({ message: 'Expenditure not found' });
//     await audit(req, 'DELETE', 'Expenditure', exp._id, exp, null);
//     await monitorBudget(await Budget.findById(exp.budget));
//     res.json({ message: 'Deleted' });
//   })
// );

// router.get(
//   '/:id/document',
//   wrap(async (req, res) => {
//     if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
//     const exp = await Expenditure.findOne({ _id: req.params.id, ...departmentScope(req.user) });
//     if (!exp || !exp.documentPath) return res.status(404).json({ message: 'Document not found' });
//     res.sendFile(path.join(UPLOAD_DIR, path.basename(exp.documentPath)));
//   })
// );

// module.exports = router;




'use strict';
const path = require('path');
const fs = require('fs');
const router = require('express').Router();
const multer = require('multer');
const { Budget, Expenditure, CATEGORIES } = require('../models');
const { authenticate, authorize, departmentScope } = require('../middleware/auth');
const { monitorBudget } = require('../services/monitoring');
const { wrap, isId, audit, parsePaging } = require('../utils/helpers');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED = new Set(['.pdf', '.png', '.jpg', '.jpeg']);
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(ALLOWED.has(path.extname(file.originalname).toLowerCase()) ? null : new Error('Only PDF, PNG or JPG files are allowed'), ALLOWED.has(path.extname(file.originalname).toLowerCase())),
});

const maybeUpload = (req, res, next) =>
  upload.single('document')(req, res, (err) => (err ? res.status(400).json({ message: err.message }) : next()));

router.use(authenticate);

router.get(
  '/',
  wrap(async (req, res) => {
    const { page, limit, skip } = parsePaging(req.query);
    const filter = { ...departmentScope(req.user) };
    const q = req.query;
    if (q.budget && isId(q.budget)) filter.budget = q.budget;
    if (q.department && req.user.role !== 'department_head' && isId(q.department)) filter.department = q.department;
    if (q.category) filter.category = q.category;
    if (q.from || q.to) {
      filter.date = {};
      if (q.from) filter.date.$gte = new Date(q.from);
      if (q.to) filter.date.$lte = new Date(q.to);
    }
    if (q.search) {
      const rx = new RegExp(String(q.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ description: rx }, { documentRef: rx }];
    }
    const [items, total] = await Promise.all([
      Expenditure.find(filter)
        .populate('department', 'name code')
        .populate({ path: 'budget', select: 'scheme financialYear' })
        .populate('recordedBy', 'name')
        .sort('-date')
        .skip(skip)
        .limit(limit)
        .lean(),
      Expenditure.countDocuments(filter),
    ]);
    res.json({ items, total, page, limit, categories: CATEGORIES });
  })
);

router.post(
  '/',
  authorize('department_head'),
  maybeUpload,
  wrap(async (req, res) => {
    const { budget: budgetId, amount, category, date, description, documentRef } = req.body;
    if (!isId(budgetId)) return res.status(400).json({ message: 'A valid budget is required' });
    const budget = await Budget.findById(budgetId);
    if (!budget) return res.status(404).json({ message: 'Budget not found' });
    if (String(budget.department) !== String(req.user.department._id)) {
      return res.status(403).json({ message: 'You can only record expenditure against your own department budgets' });
    }
    if (budget.status !== 'active') return res.status(400).json({ message: 'This budget is closed' });
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return res.status(400).json({ message: 'Amount must be a positive number' });
    const when = new Date(date);
    if (Number.isNaN(when.getTime())) return res.status(400).json({ message: 'A valid date is required' });
    if (when > new Date()) return res.status(400).json({ message: 'Expenditure date cannot be in the future' });
    if (when < budget.startDate || when > budget.endDate) {
      return res.status(400).json({ message: 'Expenditure date falls outside the budget period' });
    }
    const exp = await Expenditure.create({
      budget: budget._id,
      department: budget.department,
      amount: Math.round(amt * 100) / 100,
      category,
      date: when,
      description,
      documentRef,
      documentPath: req.file ? req.file.filename : undefined,
      recordedBy: req.user._id,
    });
    await audit(req, 'CREATE', 'Expenditure', exp._id, null, exp);
    const result = await monitorBudget(budget);
    res.status(201).json({ expenditure: exp, utilization: result.summary, alertsTriggered: result.findings.map((f) => f.type) });
  })
);

/** A Department Head may correct a mistake in a payment recorded for their own department. */
router.put(
  '/:id',
  authorize('department_head'),
  maybeUpload,
  wrap(async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const exp = await Expenditure.findOne({ _id: req.params.id, department: req.user.department._id });
    if (!exp) return res.status(404).json({ message: 'Expenditure not found in your department' });
    const budget = await Budget.findById(exp.budget);
    if (!budget || budget.status !== 'active') return res.status(400).json({ message: 'This budget is closed, so its payments can no longer be changed' });
    const { amount, category, date, description, documentRef } = req.body;
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return res.status(400).json({ message: 'Amount must be a positive number' });
    if (!CATEGORIES.includes(category)) return res.status(400).json({ message: 'Choose a valid category' });
    const when = new Date(date);
    if (Number.isNaN(when.getTime())) return res.status(400).json({ message: 'A valid date is required' });
    if (when > new Date()) return res.status(400).json({ message: 'Expenditure date cannot be in the future' });
    if (when < budget.startDate || when > budget.endDate) return res.status(400).json({ message: 'Expenditure date falls outside the budget period' });
    const before = exp.toObject();
    exp.amount = Math.round(amt * 100) / 100;
    exp.category = category;
    exp.date = when;
    exp.description = description || '';
    exp.documentRef = documentRef || '';
    if (req.file) {
      if (exp.documentPath) fs.promises.unlink(path.join(UPLOAD_DIR, path.basename(exp.documentPath))).catch(() => {});
      exp.documentPath = req.file.filename;
    }
    await exp.save();
    await audit(req, 'UPDATE', 'Expenditure', exp._id, before, exp);
    const result = await monitorBudget(budget);
    res.json({ expenditure: exp, utilization: result.summary, alertsTriggered: result.findings.map((f) => f.type) });
  })
);

router.delete(
  '/:id',
  authorize('admin', 'department_head'),
  wrap(async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const exp = await Expenditure.findOneAndDelete({ _id: req.params.id, ...departmentScope(req.user) });
    if (!exp) return res.status(404).json({ message: 'Expenditure not found' });
    await audit(req, 'DELETE', 'Expenditure', exp._id, exp, null);
    await monitorBudget(await Budget.findById(exp.budget));
    res.json({ message: 'Deleted' });
  })
);

router.get(
  '/:id/document',
  wrap(async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const exp = await Expenditure.findOne({ _id: req.params.id, ...departmentScope(req.user) });
    if (!exp || !exp.documentPath) return res.status(404).json({ message: 'Document not found' });
    res.sendFile(path.join(UPLOAD_DIR, path.basename(exp.documentPath)));
  })
);

module.exports = router;