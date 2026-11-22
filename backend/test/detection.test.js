'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { utilizationPct, timeElapsedPct, evaluateBudget, round2 } = require('../src/services/detection');
const { MINISTRIES, CRORE, FY_START, FY_END } = require('../seed/data');
const { generateTransactions } = require('../seed/generate');

const budget = (over = {}) => ({
  allocatedAmount: 1000,
  startDate: '2026-04-01',
  endDate: '2027-03-31T23:59:59Z',
  ...over,
});
const types = (r) => r.findings.map((f) => f.type);

test('utilizationPct is exact and safe for zero allocation', () => {
  assert.equal(utilizationPct(250, 1000), 25);
  assert.equal(utilizationPct(333.33, 1000), 33.33);
  assert.equal(utilizationPct(10, 0), 0);
  assert.equal(round2(0.1 + 0.2), 0.3);
});

test('timeElapsedPct clamps and measures the period', () => {
  assert.equal(timeElapsedPct('2026-01-01', '2026-01-11', '2026-01-06'), 50);
  assert.equal(timeElapsedPct('2026-01-01', '2026-01-11', '2025-12-01'), 0);
  assert.equal(timeElapsedPct('2026-01-01', '2026-01-11', '2026-06-01'), 100);
});

test('brief rule: under-utilization fires when <40% spent after 70% of time', () => {
  const asOf = '2026-12-31'; // ~75% of the year
  const low = evaluateBudget({ budget: budget(), expenditures: [{ amount: 300, date: '2026-12-01' }], asOf });
  assert.ok(types(low).includes('Under-utilization'));
  const ok = evaluateBudget({ budget: budget(), expenditures: [{ amount: 450, date: '2026-12-01' }], asOf });
  assert.ok(!types(ok).includes('Under-utilization'));
  const early = evaluateBudget({ budget: budget(), expenditures: [{ amount: 50, date: '2026-07-01' }], asOf: '2026-08-01' });
  assert.ok(!types(early).includes('Under-utilization'));
});

test('overspending: warning at 90%, critical above 100%', () => {
  const warn = evaluateBudget({ budget: budget(), expenditures: [{ amount: 920, date: '2026-09-01' }], asOf: '2026-10-01' });
  assert.equal(warn.findings.find((f) => f.type === 'Overspending').severity, 'High');
  const crit = evaluateBudget({ budget: budget(), expenditures: [{ amount: 1000.01, date: '2026-09-01' }], asOf: '2026-10-01' });
  assert.equal(crit.findings.find((f) => f.type === 'Overspending').severity, 'Critical');
  const exact = evaluateBudget({ budget: budget(), expenditures: [{ amount: 1000, date: '2026-09-01' }], asOf: '2026-10-01' });
  assert.notEqual(exact.findings.find((f) => f.type === 'Overspending').severity, 'Critical');
});

test('transaction spike uses z-score against earlier history', () => {
  const normal = [100, 105, 98, 102, 101, 99].map((a, i) => ({ amount: a, date: `2026-0${4 + (i % 5)}-10` }));
  const withSpike = [...normal, { amount: 400, date: '2026-09-20' }];
  const r = evaluateBudget({ budget: budget({ allocatedAmount: 100000 }), expenditures: withSpike, asOf: '2026-09-25' });
  assert.ok(types(r).includes('Spike'));
  const calm = evaluateBudget({ budget: budget({ allocatedAmount: 100000 }), expenditures: [...normal, { amount: 104, date: '2026-09-20' }], asOf: '2026-09-25' });
  assert.ok(!types(calm).includes('Spike'));
});

test('inactivity fires after the configured idle days while funds remain', () => {
  const r = evaluateBudget({ budget: budget(), expenditures: [{ amount: 100, date: '2026-06-01' }], asOf: '2026-08-15' });
  assert.ok(types(r).includes('Inactivity'));
  const fresh = evaluateBudget({ budget: budget(), expenditures: [{ amount: 100, date: '2026-08-10' }], asOf: '2026-08-15' });
  assert.ok(!types(fresh).includes('Inactivity'));
});

test('custom thresholds override defaults', () => {
  const r = evaluateBudget({
    budget: budget(),
    expenditures: [{ amount: 600, date: '2026-12-01' }],
    thresholds: { underUtilizationSpentPct: 80 },
    asOf: '2026-12-31',
  });
  assert.ok(types(r).includes('Under-utilization'));
});

test('transactions after the as-of date are ignored', () => {
  const r = evaluateBudget({ budget: budget(), expenditures: [{ amount: 999, date: '2027-01-01' }], asOf: '2026-06-01' });
  assert.equal(r.summary.spent, 0);
});

// ---- Seed data consistency ----
const AS_OF = '2026-10-17';
const evalMinistry = (m) => {
  const allocated = m.be2026 * CRORE;
  const txs = generateTransactions({ code: m.code, schemeName: 's', allocated, targetPct: m.scenario.targetPct, asOf: AS_OF, startDate: FY_START, financialYear: '2026-27', spike: !!m.scenario.spike, idleSince: m.scenario.idleSince });
  return { txs, ...evaluateBudget({ budget: { allocatedAmount: allocated, startDate: FY_START, endDate: `${FY_END}T23:59:59Z` }, expenditures: txs, asOf: AS_OF }) };
};

test('seed: generated spend equals target % of the real allocation, to the rupee', () => {
  for (const m of MINISTRIES) {
    const { summary, txs } = evalMinistry(m);
    const expected = Math.round(m.be2026 * CRORE * m.scenario.targetPct / 100);
    assert.equal(txs.reduce((a, t) => a + t.amount, 0), expected, m.code);
    assert.ok(Math.abs(summary.utilizationPct - m.scenario.targetPct) < 0.01, m.code);
  }
});

test('seed: demo scenarios raise the intended alerts (and ordinary ministries stay quiet)', () => {
  const byCode = Object.fromEntries(MINISTRIES.map((m) => [m.code, types(evalMinistry(m))]));
  assert.ok(byCode.MCAFPD.includes('Deviation'));
  assert.ok(byCode.MCF.includes('Spike'));
  assert.ok(byCode.MOHUA.includes('Inactivity'));
  for (const quiet of ['DEF', 'RLY', 'MHA', 'MORD', 'MAFW', 'MOE', 'MOHFW', 'MORTH']) {
    assert.deepEqual(byCode[quiet], [], `${quiet} should have no alerts`);
  }
});

test('seed: real allocations match the published PRS table totals', () => {
  assert.equal(MINISTRIES.length, 13);
  assert.equal(MINISTRIES.find((m) => m.code === 'DEF').be2026, 784678);
  assert.equal(MINISTRIES.find((m) => m.code === 'MJS').be2026, 94808);
});
