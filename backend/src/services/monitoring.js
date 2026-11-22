'use strict';
const { Budget, Expenditure, Alert, Setting } = require('../models');
const { DEFAULT_THRESHOLDS, evaluateBudget } = require('./detection');

async function getThresholds() {
  const doc = await Setting.findOne({ key: 'thresholds' }).lean();
  return { ...DEFAULT_THRESHOLDS, ...(doc ? doc.value : {}) };
}

/**
 * Evaluates one budget and synchronises the Alert collection:
 *  - a finding creates (or refreshes) one open alert per budget+type,
 *  - alerts whose condition no longer holds are auto-resolved.
 * Returns the evaluation summary.
 */
async function monitorBudget(budget, { thresholds, asOf = new Date() } = {}) {
  const th = thresholds || (await getThresholds());
  const exps = await Expenditure.find({ budget: budget._id }).select('amount date').lean();
  const { findings, summary } = evaluateBudget({ budget, expenditures: exps, thresholds: th, asOf });

  const activeTypes = new Set(findings.map((f) => f.type));
  for (const f of findings) {
    const existing = await Alert.findOne({ budget: budget._id, type: f.type, status: { $in: ['open', 'acknowledged'] } });
    if (existing) {
      existing.severity = f.severity;
      existing.message = f.message;
      existing.metrics = f.metrics;
      await existing.save();
    } else {
      await Alert.create({
        department: budget.department,
        budget: budget._id,
        type: f.type,
        severity: f.severity,
        message: f.message,
        metrics: f.metrics,
        timestamp: asOf,
      });
    }
  }
  await Alert.updateMany(
    { budget: budget._id, status: { $in: ['open', 'acknowledged'] }, type: { $nin: [...activeTypes] } },
    { $set: { status: 'resolved', autoResolved: true, resolvedAt: new Date() } }
  );
  return { summary, findings };
}

/** Runs the monitoring engine over every active budget. */
async function runMonitoring(asOf = new Date()) {
  const thresholds = await getThresholds();
  const budgets = await Budget.find({ status: 'active' });
  let alertsRaised = 0;
  for (const b of budgets) {
    const { findings } = await monitorBudget(b, { thresholds, asOf });
    alertsRaised += findings.length;
  }
  return { budgetsChecked: budgets.length, activeFindings: alertsRaised };
}

module.exports = { getThresholds, monitorBudget, runMonitoring };
