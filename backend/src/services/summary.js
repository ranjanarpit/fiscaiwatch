'use strict';
const { Budget, Expenditure, Alert } = require('../models');
const { departmentScope } = require('../middleware/auth');
const { utilizationPct, timeElapsedPct, round2 } = require('./detection');

/** Per-department roll-up of allocation, spend and open alerts, honouring the user's scope. */
async function departmentSummary(user, { financialYear } = {}) {
  const budgetFilter = { ...departmentScope(user) };
  if (financialYear) budgetFilter.financialYear = financialYear;
  const budgets = await Budget.find(budgetFilter).populate('department', 'name code').lean();
  const budgetIds = budgets.map((b) => b._id);

  const [spentRows, alertRows] = await Promise.all([
    Expenditure.aggregate([{ $match: { budget: { $in: budgetIds } } }, { $group: { _id: '$budget', spent: { $sum: '$amount' } } }]),
    Alert.aggregate([
      { $match: { budget: { $in: budgetIds }, status: { $in: ['open', 'acknowledged'] } } },
      { $group: { _id: '$department', count: { $sum: 1 } } },
    ]),
  ]);
  const spentMap = new Map(spentRows.map((r) => [String(r._id), r.spent]));
  const alertMap = new Map(alertRows.map((r) => [String(r._id), r.count]));

  const byDept = new Map();
  for (const b of budgets) {
    const key = String(b.department._id);
    if (!byDept.has(key)) {
      byDept.set(key, { departmentId: key, department: b.department.name, code: b.department.code, allocated: 0, spent: 0, budgets: 0, timeElapsedPct: 0 });
    }
    const row = byDept.get(key);
    row.allocated += b.allocatedAmount;
    row.spent += spentMap.get(String(b._id)) || 0;
    row.budgets += 1;
    row.timeElapsedPct = Math.max(row.timeElapsedPct, timeElapsedPct(b.startDate, b.endDate));
  }
  return [...byDept.values()]
    .map((r) => ({
      ...r,
      allocated: round2(r.allocated),
      spent: round2(r.spent),
      remaining: round2(r.allocated - r.spent),
      utilizationPct: utilizationPct(r.spent, r.allocated),
      openAlerts: alertMap.get(r.departmentId) || 0,
    }))
    .sort((a, b) => b.allocated - a.allocated);
}

module.exports = { departmentSummary };
