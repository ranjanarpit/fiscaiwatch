'use strict';
/**
 * Usage:  npm run seed -- --reset [--as-of=2026-10-17]
 * Loads real Union Budget 2026-27 allocations, demo users, and a modelled spending profile.
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const connectDB = require('../src/config/db');
const { Department, User, Budget, Expenditure, Alert, AuditLog, Setting } = require('../src/models');
const { DEFAULT_THRESHOLDS } = require('../src/services/detection');
const { runMonitoring } = require('../src/services/monitoring');
const { SOURCE, MINISTRIES, CRORE, FINANCIAL_YEAR, FY_START, FY_END } = require('./data');
const { generateTransactions } = require('./generate');
const { passwordError } = require('../src/utils/validators');

const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || '').split('=')[1];

(async () => {
  const asOf = arg('as-of') ? new Date(arg('as-of')) : new Date();
  const reset = process.argv.includes('--reset');
  const password = process.env.SEED_PASSWORD;
  if (!password) {
    console.error('Set SEED_PASSWORD in backend/.env (or in the terminal) before seeding.');
    process.exit(1);
  }
  if (passwordError(password)) {
    console.error(passwordError(password));
    process.exit(1);
  }
  await connectDB(process.env.MONGODB_URI);

  if ((await Department.countDocuments()) > 0 && !reset) {
    console.log('Database already has data. Re-run with --reset to wipe and reseed.');
    process.exit(0);
  }
  await Promise.all([Department, Budget, Expenditure, Alert, AuditLog, Setting].map((m) => m.deleteMany({})));
  await User.deleteMany({ role: { $ne: 'owner' } });

  const passwordHash = await bcrypt.hash(password, 10);

  await Setting.create({ key: 'thresholds', value: DEFAULT_THRESHOLDS });

  const admin = await User.create({ name: 'System Administrator', email: 'admin@fiscaiwatch.gov.in', role: 'admin', passwordHash });
  await User.create({ name: 'Finance Officer', email: 'finance@fiscaiwatch.gov.in', role: 'finance_officer', passwordHash });

  let txCount = 0;
  for (const m of MINISTRIES) {
    const dept = await Department.create({ name: m.name, code: m.code, description: 'Union Government ministry' });
    await User.create({ name: `Head, ${m.code}`, email: `${m.code.toLowerCase()}.head@fiscaiwatch.gov.in`, role: 'department_head', department: dept._id, passwordHash });

    const scheme = `Union Budget ${FINANCIAL_YEAR} - Budget Estimate`;
    const budget = await Budget.create({
      financialYear: FINANCIAL_YEAR,
      period: 'annual',
      department: dept._id,
      scheme,
      allocatedAmount: m.be2026 * CRORE,
      allocationDate: new Date('2026-02-01'),
      startDate: new Date(FY_START),
      endDate: new Date(`${FY_END}T23:59:59Z`),
      source: SOURCE,
      createdBy: admin._id,
    });

    const txs = generateTransactions({
      code: m.code,
      schemeName: scheme,
      allocated: budget.allocatedAmount,
      targetPct: m.scenario.targetPct,
      asOf,
      startDate: FY_START,
      financialYear: FINANCIAL_YEAR,
      spike: !!m.scenario.spike,
      idleSince: m.scenario.idleSince,
    });
    await Expenditure.insertMany(txs.map((t) => ({ ...t, budget: budget._id, department: dept._id, recordedBy: admin._id })));
    txCount += txs.length;
  }

  const result = await runMonitoring(asOf);
  const alerts = await Alert.find().populate('department', 'code').lean();
  console.log(`Seeded ${MINISTRIES.length} ministries, ${txCount} transactions (as of ${asOf.toISOString().slice(0, 10)}).`);
  console.log('Monitoring:', result);
  alerts.forEach((a) => console.log(` - [${a.severity}] ${a.department.code} ${a.type}: ${a.message}`));
  console.log('\nDemo logins created. The password is the SEED_PASSWORD you set.');
  console.log(' admin@fiscaiwatch.gov.in | finance@fiscaiwatch.gov.in | <code>.head@fiscaiwatch.gov.in (e.g. mjs.head@...)');
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});