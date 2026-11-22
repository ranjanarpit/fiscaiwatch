'use strict';
/**
 * Pure detection logic (no database access) so every calculation can be unit-tested.
 * All money values are plain numbers in rupees.
 */

const DEFAULT_THRESHOLDS = {
  underUtilizationSpentPct: 40, // flag if spent < 40% ...
  underUtilizationTimePct: 70, // ... after 70% of the budget period has elapsed
  overspendWarningPct: 90, // warning when utilization reaches 90%
  overspendCriticalPct: 100, // critical when utilization exceeds 100% of approved budget
  paceDeviationPoints: 25, // spending ahead of time elapsed by more than 25 percentage points
  spikeZScore: 3, // single transaction this many std-devs above the budget's own history
  spikeMinHistory: 5, // need at least this many earlier transactions to score a spike
  spikeMonthlyMultiple: 2.5, // monthly spend this many times the average of earlier months
  inactivityDays: 45, // no expenditure for this many days while funds remain
};

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function utilizationPct(spent, allocated) {
  if (!allocated || allocated <= 0) return 0;
  return round2((spent / allocated) * 100);
}

/** Percentage of the budget period that has elapsed at `asOf`, clamped to 0-100. */
function timeElapsedPct(startDate, endDate, asOf = new Date()) {
  const s = new Date(startDate).getTime();
  const e = new Date(endDate).getTime();
  const t = new Date(asOf).getTime();
  if (!(e > s)) return 0;
  return round2(Math.min(100, Math.max(0, ((t - s) / (e - s)) * 100)));
}

function mean(xs) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function stdDev(xs) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

/** Month key like 2026-07 (UTC). */
const monthKey = (d) => new Date(d).toISOString().slice(0, 7);

/**
 * Evaluate one budget. `expenditures` = [{ amount, date }]. Returns a list of findings:
 * { type, severity, message, metrics }
 * Types: Under-utilization | Overspending | Spike | Inactivity | Deviation
 */
function evaluateBudget({ budget, expenditures, thresholds = {}, asOf = new Date() }) {
  const th = { ...DEFAULT_THRESHOLDS, ...thresholds };
  const findings = [];
  const asOfDate = new Date(asOf);

  // Only count spending up to the evaluation date (supports back-dated simulation).
  const exps = expenditures
    .filter((x) => new Date(x.date) <= asOfDate)
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const allocated = budget.allocatedAmount;
  const spent = round2(exps.reduce((a, x) => a + x.amount, 0));
  const utilPct = utilizationPct(spent, allocated);
  const timePct = timeElapsedPct(budget.startDate, budget.endDate, asOfDate);
  const remaining = round2(allocated - spent);
  const base = { allocated, spent, remaining, utilizationPct: utilPct, timeElapsedPct: timePct };

  const started = asOfDate >= new Date(budget.startDate);
  const ended = asOfDate > new Date(budget.endDate);

  // Thresholds are compared on UNROUNDED values: rounding for display must never hide an overspend
  // (e.g. spending 1000.01 against 1000 rounds to 100.00% but is still over budget).
  const rawUtil = allocated > 0 ? (spent / allocated) * 100 : 0;
  const rawTime =
    new Date(budget.endDate) > new Date(budget.startDate)
      ? Math.min(100, Math.max(0, ((asOfDate - new Date(budget.startDate)) / (new Date(budget.endDate) - new Date(budget.startDate))) * 100))
      : 0;

  // 1. Overspending / deviation beyond approved budget
  if (rawUtil > th.overspendCriticalPct) {
    findings.push({
      type: 'Overspending',
      severity: 'Critical',
      message: `Expenditure exceeds the approved budget by ${round2(spent - allocated)} (${utilPct}% utilized).`,
      metrics: base,
    });
  } else if (rawUtil >= th.overspendWarningPct) {
    findings.push({
      type: 'Overspending',
      severity: 'High',
      message: `${utilPct}% of the approved budget is already used (threshold ${th.overspendWarningPct}%).`,
      metrics: base,
    });
  }

  // 2. Under-utilization (e.g. < 40% spent after 70% of time elapsed)
  if (started && rawTime >= th.underUtilizationTimePct && rawUtil < th.underUtilizationSpentPct) {
    const severity = rawUtil < th.underUtilizationSpentPct / 2 || rawTime >= 90 ? 'High' : 'Medium';
    findings.push({
      type: 'Under-utilization',
      severity,
      message: `Only ${utilPct}% spent after ${timePct}% of the period has elapsed (rule: < ${th.underUtilizationSpentPct}% after ${th.underUtilizationTimePct}%).`,
      metrics: base,
    });
  }

  // 3. Pace deviation - spending far ahead of the calendar (risk of early exhaustion / front-loading)
  if (started && !ended && rawTime > 0 && rawUtil - rawTime > th.paceDeviationPoints && rawUtil <= th.overspendCriticalPct) {
    findings.push({
      type: 'Deviation',
      severity: rawUtil - rawTime > th.paceDeviationPoints * 2 ? 'High' : 'Medium',
      message: `Utilization (${utilPct}%) is ${round2(utilPct - timePct)} points ahead of time elapsed (${timePct}%).`,
      metrics: base,
    });
  }

  // 4. Transaction spike - latest transaction vs the budget's own earlier history
  if (exps.length > th.spikeMinHistory) {
    const last = exps[exps.length - 1];
    const history = exps.slice(0, -1).map((x) => x.amount);
    const m = mean(history);
    const sd = stdDev(history);
    if (sd > 0) {
      const z = (last.amount - m) / sd;
      if (z >= th.spikeZScore) {
        findings.push({
          type: 'Spike',
          severity: z >= th.spikeZScore * 2 ? 'High' : 'Medium',
          message: `Latest transaction of ${round2(last.amount)} is ${round2(z)} standard deviations above the usual ${round2(m)}.`,
          metrics: { ...base, transactionAmount: round2(last.amount), mean: round2(m), stdDev: round2(sd), zScore: round2(z) },
        });
      }
    }
  }

  // 5. Monthly spike - current month vs average of earlier months
  const byMonth = new Map();
  exps.forEach((x) => byMonth.set(monthKey(x.date), (byMonth.get(monthKey(x.date)) || 0) + x.amount));
  const months = [...byMonth.keys()].sort();
  if (months.length >= 4) {
    const currentKey = months[months.length - 1];
    const prior = months.slice(0, -1).map((k) => byMonth.get(k));
    const avgPrior = mean(prior);
    const cur = byMonth.get(currentKey);
    if (avgPrior > 0 && cur / avgPrior >= th.spikeMonthlyMultiple && !findings.some((f) => f.type === 'Spike')) {
      findings.push({
        type: 'Spike',
        severity: cur / avgPrior >= th.spikeMonthlyMultiple * 2 ? 'High' : 'Medium',
        message: `Spending in ${currentKey} (${round2(cur)}) is ${round2(cur / avgPrior)}x the average of earlier months (${round2(avgPrior)}).`,
        metrics: { ...base, month: currentKey, monthlySpend: round2(cur), averagePriorMonths: round2(avgPrior) },
      });
    }
  }

  // 6. Prolonged inactivity of allocated funds
  if (started && !ended && remaining > 0) {
    const lastDate = exps.length ? new Date(exps[exps.length - 1].date) : new Date(budget.startDate);
    const idleDays = Math.floor((asOfDate - lastDate) / 86400000);
    if (idleDays >= th.inactivityDays) {
      findings.push({
        type: 'Inactivity',
        severity: idleDays >= th.inactivityDays * 2 ? 'High' : 'Low',
        message: `No expenditure recorded for ${idleDays} days while ${round2(remaining)} remains unspent.`,
        metrics: { ...base, idleDays },
      });
    }
  }

  return { findings, summary: base };
}

module.exports = { DEFAULT_THRESHOLDS, round2, utilizationPct, timeElapsedPct, evaluateBudget, mean, stdDev, monthKey };
