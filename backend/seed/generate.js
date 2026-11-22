'use strict';
/**
 * Deterministic (no randomness) generator for the demo spending profile.
 * Publicly available data only gives annual ministry totals, not individual transactions, so the
 * transactions are modelled: each ministry's cumulative spend at `asOf` equals `targetPct` of its
 * real allocation, phased over the four bill-payment dates of each month. Every generated record
 * is labelled "Simulated entry" in its description.
 */
const CATEGORY_CYCLE = ['Grants & Subsidies', 'Salaries', 'Capital', 'Operations', 'Procurement', 'Maintenance'];
const PAY_DAYS = [5, 12, 19, 26];

function generateTransactions({ code, schemeName, allocated, targetPct, asOf, startDate, financialYear, spike = false, idleSince = null }) {
  const asOfDate = new Date(asOf);
  const start = new Date(startDate);
  const stop = idleSince ? new Date(idleSince) : asOfDate;

  const dates = [];
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  while (cursor <= stop) {
    for (const d of PAY_DAYS) {
      const dt = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), d));
      if (dt >= start && dt <= stop) dates.push(dt);
    }
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  if (!dates.length) return [];

  // Gentle deterministic variation (+/- ~12%) so payments are not identical
  const weights = dates.map((_, i) => 1 + 0.12 * Math.sin(i * 1.7 + code.length));
  if (spike) weights[weights.length - 1] *= 3; // one large lump-sum release on the latest date

  const target = Math.round((allocated * targetPct) / 100);
  const wSum = weights.reduce((a, b) => a + b, 0);
  const amounts = weights.map((w) => Math.floor((target * w) / wSum));
  amounts[amounts.length - 1] += target - amounts.reduce((a, b) => a + b, 0); // exact total

  return dates.map((date, i) => {
    const category = CATEGORY_CYCLE[i % CATEGORY_CYCLE.length];
    return {
      date,
      amount: amounts[i],
      category,
      description: `Simulated entry: ${category.toLowerCase()} release - ${schemeName}`,
      documentRef: `VCH/${code}/${financialYear}/${String(i + 1).padStart(4, '0')}`,
    };
  });
}

module.exports = { generateTransactions };
