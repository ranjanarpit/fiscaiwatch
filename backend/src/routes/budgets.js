'use strict';
const router = require('express').Router();
const { Budget, Expenditure, Alert } = require('../models');
const { authenticate, authorize, departmentScope } = require('../middleware/auth');
const { monitorBudget } = require('../services/monitoring');
const { utilizationPct, timeElapsedPct, round2 } = require('../services/detection');
const { wrap, isId, audit, pick } = require('../utils/helpers');

const FIELDS = ['financialYear', 'period', 'quarter', 'department', 'scheme', 'allocatedAmount', 'allocationDate', 'startDate', 'endDate', 'status', 'source'];

async function spentByBudget(budgetIds) {
  const rows = await Expenditure.aggregate([
    { $match: { budget: { $in: budgetIds } } },
    { $group: { _id: '$budget', spent: { $sum: '$amount' }, count: { $sum: 1 }, last: { $max: '$date' } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
}

function decorate(b, stat) {
  const spent = round2(stat ? stat.spent : 0);
  return {
    ...b,
    spent,
    remaining: round2(b.allocatedAmount - spent),
    utilizationPct: utilizationPct(spent, b.allocatedAmount),
    timeElapsedPct: timeElapsedPct(b.startDate, b.endDate),
    transactions: stat ? stat.count : 0,
    lastExpenditureDate: stat ? stat.last : null,
  };
}

router.use(authenticate);

router.get(
  '/',
  wrap(async (req, res) => {
    const filter = { ...departmentScope(req.user) };
    if (req.query.financialYear) filter.financialYear = req.query.financialYear;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.department && req.user.role !== 'department_head') filter.department = req.query.department;
    const budgets = await Budget.find(filter).populate('department', 'name code').sort('financialYear department scheme').lean();
    const stats = await spentByBudget(budgets.map((b) => b._id));
    res.json(budgets.map((b) => decorate(b, stats.get(String(b._id)))));
  })
);

router.get(
  '/:id',
  wrap(async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const b = await Budget.findOne({ _id: req.params.id, ...departmentScope(req.user) }).populate('department', 'name code').lean();
    if (!b) return res.status(404).json({ message: 'Budget not found' });
    const stats = await spentByBudget([b._id]);
    res.json(decorate(b, stats.get(String(b._id))));
  })
);

router.post(
  '/',
  authorize('admin'),
  wrap(async (req, res) => {
    const budget = await Budget.create({ ...pick(req.body, FIELDS), createdBy: req.user._id });
    await audit(req, 'CREATE', 'Budget', budget._id, null, budget);
    await monitorBudget(budget);
    res.status(201).json(budget);
  })
);

router.put(
  '/:id',
  authorize('admin'),
  wrap(async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const budget = await Budget.findById(req.params.id);
    if (!budget) return res.status(404).json({ message: 'Budget not found' });
    const before = budget.toObject();
    Object.assign(budget, pick(req.body, FIELDS));
    await budget.save();
    await audit(req, 'UPDATE', 'Budget', budget._id, before, budget);
    await monitorBudget(budget);
    res.json(budget);
  })
);

router.delete(
  '/:id',
  authorize('admin'),
  wrap(async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const budget = await Budget.findByIdAndDelete(req.params.id);
    if (!budget) return res.status(404).json({ message: 'Budget not found' });
    // Remove the budget's payments and alerts too, so nothing is left pointing at it.
    const [spent, alerts] = await Promise.all([Expenditure.deleteMany({ budget: budget._id }), Alert.deleteMany({ budget: budget._id })]);
    await audit(req, 'DELETE', 'Budget', budget._id, { ...budget.toObject(), expendituresDeleted: spent.deletedCount, alertsDeleted: alerts.deletedCount }, null);
    res.json({ message: 'Deleted', expendituresDeleted: spent.deletedCount });
  })
);

module.exports = router;