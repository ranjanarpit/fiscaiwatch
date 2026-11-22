'use strict';
const router = require('express').Router();
const mongoose = require('mongoose');
const { Expenditure, Alert, Budget } = require('../models');
const { authenticate, departmentScope } = require('../middleware/auth');
const { departmentSummary } = require('../services/summary');
const { utilizationPct, round2 } = require('../services/detection');
const { wrap } = require('../utils/helpers');

router.use(authenticate);

router.get(
  '/summary',
  wrap(async (req, res) => {
    const scope = departmentScope(req.user);
    const financialYear = req.query.financialYear;
    const departments = await departmentSummary(req.user, { financialYear });

    // Restrict expenditure/alert aggregation to the budgets of the chosen year (if any)
    const budgetFilter = { ...scope };
    if (financialYear) budgetFilter.financialYear = financialYear;
    const budgetIds = (await Budget.find(budgetFilter).select('_id').lean()).map((b) => b._id);
    const expMatch = { budget: { $in: budgetIds } };

    const [categories, monthly, alertsBySeverity, alertsByType, responseRows, recentAlerts, years] = await Promise.all([
      Expenditure.aggregate([{ $match: expMatch }, { $group: { _id: '$category', total: { $sum: '$amount' } } }, { $sort: { total: -1 } }]),
      Expenditure.aggregate([
        { $match: expMatch },
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Alert.aggregate([{ $match: { budget: { $in: budgetIds }, status: { $in: ['open', 'acknowledged'] } } }, { $group: { _id: '$severity', count: { $sum: 1 } } }]),
      Alert.aggregate([{ $match: { budget: { $in: budgetIds } } }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
      Alert.aggregate([
        { $match: { budget: { $in: budgetIds }, acknowledgedAt: { $exists: true } } },
        { $project: { hours: { $divide: [{ $subtract: ['$acknowledgedAt', '$timestamp'] }, 3600000] } } },
        { $group: { _id: null, avg: { $avg: '$hours' }, n: { $sum: 1 } } },
      ]),
      Alert.find({ budget: { $in: budgetIds }, status: 'open' }).populate('department', 'name code').populate('budget', 'scheme').sort('-timestamp').limit(6).lean(),
      Budget.distinct('financialYear', scope),
    ]);

    const allocated = round2(departments.reduce((a, d) => a + d.allocated, 0));
    const spent = round2(departments.reduce((a, d) => a + d.spent, 0));

    // "Under-utilized funds" = unspent money on budgets that currently carry an open under-utilization alert
    const underAlerts = await Alert.find({ budget: { $in: budgetIds }, type: 'Under-utilization', status: { $in: ['open', 'acknowledged'] } }).select('metrics').lean();
    const underUtilizedFunds = round2(underAlerts.reduce((a, x) => a + ((x.metrics && x.metrics.remaining) || 0), 0));

    res.json({
      financialYear: financialYear || null,
      financialYears: years.sort().reverse(),
      totals: {
        allocated,
        spent,
        remaining: round2(allocated - spent),
        utilizationPct: utilizationPct(spent, allocated),
        departments: departments.length,
        openAlerts: alertsBySeverity.reduce((a, x) => a + x.count, 0),
        underUtilizedFunds,
      },
      kpis: {
        anomaliesDetected: alertsByType.reduce((a, x) => a + x.count, 0),
        avgAlertResponseHours: responseRows[0] ? round2(responseRows[0].avg) : null,
        alertsAcknowledged: responseRows[0] ? responseRows[0].n : 0,
      },
      departments,
      categories: categories.map((c) => ({ category: c._id, total: round2(c.total) })),
      monthlyTrend: monthly.map((m) => ({ month: m._id, total: round2(m.total), count: m.count })),
      alertsBySeverity: alertsBySeverity.map((a) => ({ severity: a._id, count: a.count })),
      alertsByType: alertsByType.map((a) => ({ type: a._id, count: a.count })),
      recentAlerts,
    });
  })
);

module.exports = router;
