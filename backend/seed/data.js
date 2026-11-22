'use strict';
/**
 * REAL allocation data: Union Budget 2026-27, ministry-wise Budget Estimates (Rs crore).
 * Source: Expenditure Budget, Union Budget 2026-27, as tabulated in PRS Legislative Research,
 * "Union Budget 2026-27: Analysis of Expenditure by Ministries" (March 2026),
 * https://prsindia.org/files/budget/budget_parliament/2026/Analysis_of_Expenditure_2026-27.pdf
 * Official originals: https://www.indiabudget.gov.in
 *
 * `be2025` / `re2025` / `actual2024` are the published comparison columns. They are kept so the
 * reports can show public under-/over-spending history next to the live numbers.
 *
 * `scenario` is NOT public data: it drives the demo spending profile used by seed/generate.js
 * (see README - "About the data").
 */
const SOURCE =
  'Expenditure Budget, Union Budget 2026-27 (ministry-wise figures as tabulated by PRS Legislative Research, Mar 2026)';

const MINISTRIES = [
  { code: 'DEF', name: 'Ministry of Defence', actual2024: 636003, be2025: 681210, re2025: 732512, be2026: 784678, scenario: { targetPct: 52 } },
  { code: 'MORTH', name: 'Ministry of Road Transport and Highways', actual2024: 299460, be2025: 287333, re2025: 287142, be2026: 309875, scenario: { targetPct: 55 } },
  { code: 'RLY', name: 'Ministry of Railways', actual2024: 255263, be2025: 255445, re2025: 255466, be2026: 281377, scenario: { targetPct: 56 } },
  { code: 'MHA', name: 'Ministry of Home Affairs', actual2024: 224585, be2025: 233211, re2025: 241485, be2026: 255234, scenario: { targetPct: 51 } },
  { code: 'MCAFPD', name: 'Ministry of Consumer Affairs, Food and Public Distribution', actual2024: 215009, be2025: 215767, re2025: 238409, be2026: 239521, scenario: { targetPct: 82 } }, // food-subsidy heavy; RE 2025-26 exceeded BE
  { code: 'MORD', name: 'Ministry of Rural Development', actual2024: 179307, be2025: 190406, re2025: 188753, be2026: 197023, scenario: { targetPct: 54 } },
  { code: 'MCF', name: 'Ministry of Chemicals and Fertilisers', actual2024: 184993, be2025: 161965, re2025: 191186, be2026: 177061, scenario: { targetPct: 58, spike: true } }, // fertiliser-subsidy lump release
  { code: 'MAFW', name: "Ministry of Agriculture and Farmers' Welfare", actual2024: 139744, be2025: 137757, re2025: 133370, be2026: 140529, scenario: { targetPct: 49 } },
  { code: 'MOE', name: 'Ministry of Education', actual2024: 110736, be2025: 128650, re2025: 121949, be2026: 139289, scenario: { targetPct: 47 } },
  { code: 'MOHFW', name: 'Ministry of Health and Family Welfare', actual2024: 90684, be2025: 99859, re2025: 96854, be2026: 106530, scenario: { targetPct: 50 } },
  { code: 'MOC', name: 'Ministry of Communications', actual2024: 147832, be2025: 108105, re2025: 79768, be2026: 102267, scenario: { targetPct: 41 } }, // RE 2025-26 was 74% of BE
  { code: 'MJS', name: 'Ministry of Jal Shakti', actual2024: 46720, be2025: 99503, re2025: 41437, be2026: 94808, scenario: { targetPct: 33 } }, // RE 2025-26 was 42% of BE
  { code: 'MOHUA', name: 'Ministry of Housing and Urban Affairs', actual2024: 53255, be2025: 96777, re2025: 57204, be2026: 85522, scenario: { targetPct: 38, idleSince: '2026-08-14' } }, // RE 2025-26 was 59% of BE
];

module.exports = { SOURCE, MINISTRIES, CRORE: 1e7, FINANCIAL_YEAR: '2026-27', FY_START: '2026-04-01', FY_END: '2027-03-31' };
