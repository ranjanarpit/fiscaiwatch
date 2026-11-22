// 'use strict';
// const router = require('express').Router();
// const PDFDocument = require('pdfkit');
// const { Expenditure, Alert, Budget } = require('../models');
// const { authenticate, departmentScope } = require('../middleware/auth');
// const { departmentSummary } = require('../services/summary');
// const { wrap, isId } = require('../utils/helpers');

// router.use(authenticate);

// const csvCell = (v) => {
//   let s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
//   if (/^[=+\-@]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
//   return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
// };
// const toCsv = (headers, rows) => [headers.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n');

// function sendCsv(res, name, csv) {
//   res.setHeader('Content-Type', 'text/csv; charset=utf-8');
//   res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
//   res.send('﻿' + csv);
// }

// /** Minimal tabular PDF: title, subtitle, header row and wrapped rows. */
// function sendPdf(res, name, title, subtitle, headers, rows, widths) {
//   const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
//   res.setHeader('Content-Type', 'application/pdf');
//   res.setHeader('Content-Disposition', `attachment; filename="${name}.pdf"`);
//   doc.pipe(res);
//   doc.fontSize(16).text(title);
//   doc.fontSize(9).fillColor('#555').text(subtitle).fillColor('#000').moveDown(0.8);
//   const left = doc.page.margins.left;
//   const drawRow = (cells, bold) => {
//     const y = doc.y;
//     if (y > doc.page.height - 60) {
//       doc.addPage();
//     }
//     const top = doc.y;
//     let x = left;
//     let maxH = 0;
//     doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
//     cells.forEach((c, i) => {
//       const h = doc.heightOfString(String(c), { width: widths[i] - 4 });
//       maxH = Math.max(maxH, h);
//     });
//     cells.forEach((c, i) => {
//       doc.text(String(c), x, top, { width: widths[i] - 4 });
//       x += widths[i];
//     });
//     doc.y = top + maxH + 4;
//     doc.moveTo(left, doc.y - 2).lineTo(left + widths.reduce((a, b) => a + b, 0), doc.y - 2).strokeColor('#ddd').stroke();
//   };
//   drawRow(headers, true);
//   rows.forEach((r) => drawRow(r, false));
//   doc.end();
// }

// const inr = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
// const crore = (n) => (Number(n) / 1e7).toFixed(2);

// router.get(
//   '/department-summary',
//   wrap(async (req, res) => {
//     const rows = await departmentSummary(req.user, { financialYear: req.query.financialYear });
//     const fmt = req.query.format || 'json';
//     const headers = ['Department', 'Code', 'Allocated (Rs crore)', 'Spent (Rs crore)', 'Remaining (Rs crore)', 'Utilization %', 'Time elapsed %', 'Open alerts'];
//     const data = rows.map((r) => [r.department, r.code, crore(r.allocated), crore(r.spent), crore(r.remaining), r.utilizationPct, r.timeElapsedPct, r.openAlerts]);
//     if (fmt === 'csv') return sendCsv(res, 'department-summary', toCsv(headers, data));
//     if (fmt === 'pdf') {
//       return sendPdf(res, 'department-summary', 'Department-wise Budget Utilization', `Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC${req.query.financialYear ? ` | FY ${req.query.financialYear}` : ''}`, headers, data, [210, 50, 100, 100, 100, 70, 70, 60]);
//     }
//     res.json(rows);
//   })
// );

// router.get(
//   '/expenditures',
//   wrap(async (req, res) => {
//     const filter = { ...departmentScope(req.user) };
//     if (req.query.budget && isId(req.query.budget)) filter.budget = req.query.budget;
//     if (req.query.from || req.query.to) {
//       filter.date = {};
//       if (req.query.from) filter.date.$gte = new Date(req.query.from);
//       if (req.query.to) filter.date.$lte = new Date(req.query.to);
//     }
//     const items = await Expenditure.find(filter).populate('department', 'name').populate('budget', 'scheme financialYear').sort('-date').limit(5000).lean();
//     const headers = ['Date', 'Department', 'Scheme', 'FY', 'Category', 'Amount (Rs)', 'Voucher ref', 'Description'];
//     const data = items.map((e) => [e.date, e.department.name, e.budget.scheme, e.budget.financialYear, e.category, e.amount, e.documentRef || '', e.description || '']);
//     if ((req.query.format || 'csv') === 'pdf') {
//       return sendPdf(res, 'expenditures', 'Expenditure Transactions', `${items.length} records`, headers, data.map((r) => [r[0].toISOString().slice(0, 10), r[1], r[2], r[3], r[4], inr(r[5]), r[6], r[7]]), [60, 140, 150, 45, 90, 90, 80, 120]);
//     }
//     sendCsv(res, 'expenditures', toCsv(headers, data));
//   })
// );

// router.get(
//   '/alerts',
//   wrap(async (req, res) => {
//     const items = await Alert.find({ ...departmentScope(req.user) }).populate('department', 'name').populate('budget', 'scheme').sort('-timestamp').limit(5000).lean();
//     const headers = ['Timestamp', 'Department', 'Scheme', 'Type', 'Severity', 'Status', 'Message'];
//     const data = items.map((a) => [a.timestamp, a.department.name, a.budget.scheme, a.type, a.severity, a.status, a.message]);
//     if ((req.query.format || 'csv') === 'pdf') {
//       return sendPdf(res, 'alerts', 'Alert Register', `${items.length} alerts`, headers, data.map((r) => [r[0].toISOString().slice(0, 10), ...r.slice(1)]), [60, 130, 130, 85, 55, 70, 250]);
//     }
//     sendCsv(res, 'alerts', toCsv(headers, data));
//   })
// );

// router.get(
//   '/budgets',
//   wrap(async (req, res) => {
//     const budgets = await Budget.find({ ...departmentScope(req.user) }).populate('department', 'name').sort('financialYear').lean();
//     const headers = ['FY', 'Department', 'Scheme', 'Period', 'Allocated (Rs)', 'Start', 'End', 'Status', 'Source'];
//     const data = budgets.map((b) => [b.financialYear, b.department.name, b.scheme, b.period, b.allocatedAmount, b.startDate, b.endDate, b.status, b.source || '']);
//     sendCsv(res, 'budgets', toCsv(headers, data));
//   })
// );

// module.exports = router;


'use strict';
const router = require('express').Router();
const PDFDocument = require('pdfkit');
const { Expenditure, Alert, Budget } = require('../models');
const { authenticate, departmentScope } = require('../middleware/auth');
const { departmentSummary } = require('../services/summary');
const { wrap, isId } = require('../utils/helpers');

router.use(authenticate);

const csvCell = (v) => {
  let s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (headers, rows) => [headers.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n');

function sendCsv(res, name, csv) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
  res.send('﻿' + csv);
}

/** Minimal tabular PDF: title, subtitle, header row and wrapped rows. */
function sendPdf(res, name, title, subtitle, headers, rows, widths) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.pdf"`);
  doc.pipe(res);
  doc.fontSize(16).text(title);
  doc.fontSize(9).fillColor('#555').text(subtitle).fillColor('#000').moveDown(0.8);
  const left = doc.page.margins.left;
  const drawRow = (cells, bold) => {
    const y = doc.y;
    if (y > doc.page.height - 60) {
      doc.addPage();
    }
    const top = doc.y;
    let x = left;
    let maxH = 0;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
    cells.forEach((c, i) => {
      const h = doc.heightOfString(String(c), { width: widths[i] - 4 });
      maxH = Math.max(maxH, h);
    });
    cells.forEach((c, i) => {
      doc.text(String(c), x, top, { width: widths[i] - 4 });
      x += widths[i];
    });
    doc.y = top + maxH + 4;
    doc.moveTo(left, doc.y - 2).lineTo(left + widths.reduce((a, b) => a + b, 0), doc.y - 2).strokeColor('#ddd').stroke();
  };
  drawRow(headers, true);
  rows.forEach((r) => drawRow(r, false));
  doc.end();
}

const inr = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const crore = (n) => (Number(n) / 1e7).toFixed(2);

router.get(
  '/department-summary',
  wrap(async (req, res) => {
    const rows = await departmentSummary(req.user, { financialYear: req.query.financialYear });
    const fmt = req.query.format || 'json';
    const headers = ['Department', 'Allocated (Rs crore)', 'Spent (Rs crore)', 'Remaining (Rs crore)', 'Utilization %', 'Time elapsed %'];
    const data = rows.map((r) => [r.department, crore(r.allocated), crore(r.spent), crore(r.remaining), r.utilizationPct, r.timeElapsedPct]);
    if (fmt === 'csv') return sendCsv(res, 'department-summary', toCsv(headers, data));
    if (fmt === 'pdf') {
      return sendPdf(res, 'department-summary', 'Department-wise Budget Utilization', `Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC${req.query.financialYear ? ` | FY ${req.query.financialYear}` : ''}`, headers, data, [250, 110, 110, 110, 90, 90]);
    }
    res.json(rows);
  })
);

router.get(
  '/expenditures',
  wrap(async (req, res) => {
    const filter = { ...departmentScope(req.user) };
    if (req.query.budget && isId(req.query.budget)) filter.budget = req.query.budget;
    if (req.query.from || req.query.to) {
      filter.date = {};
      if (req.query.from) filter.date.$gte = new Date(req.query.from);
      if (req.query.to) filter.date.$lte = new Date(req.query.to);
    }
    const items = await Expenditure.find(filter).populate('department', 'name').populate('budget', 'scheme financialYear').sort('-date').limit(5000).lean();
    const headers = ['Date', 'Department', 'Scheme', 'FY', 'Category', 'Amount (Rs)', 'Voucher ref', 'Description'];
    const data = items.map((e) => [e.date, e.department.name, e.budget.scheme, e.budget.financialYear, e.category, e.amount, e.documentRef || '', e.description || '']);
    if ((req.query.format || 'csv') === 'pdf') {
      return sendPdf(res, 'expenditures', 'Expenditure Transactions', `${items.length} records`, headers, data.map((r) => [r[0].toISOString().slice(0, 10), r[1], r[2], r[3], r[4], inr(r[5]), r[6], r[7]]), [60, 140, 150, 45, 90, 90, 80, 120]);
    }
    sendCsv(res, 'expenditures', toCsv(headers, data));
  })
);

router.get(
  '/alerts',
  wrap(async (req, res) => {
    const items = await Alert.find({ ...departmentScope(req.user) }).populate('department', 'name').populate('budget', 'scheme').sort('-timestamp').limit(5000).lean();
    const headers = ['Timestamp', 'Department', 'Scheme', 'Type', 'Severity', 'Status', 'Message'];
    const data = items.map((a) => [a.timestamp, a.department.name, a.budget.scheme, a.type, a.severity, a.status, a.message]);
    if ((req.query.format || 'csv') === 'pdf') {
      return sendPdf(res, 'alerts', 'Alert Register', `${items.length} alerts`, headers, data.map((r) => [r[0].toISOString().slice(0, 10), ...r.slice(1)]), [60, 130, 130, 85, 55, 70, 250]);
    }
    sendCsv(res, 'alerts', toCsv(headers, data));
  })
);

router.get(
  '/budgets',
  wrap(async (req, res) => {
    const budgets = await Budget.find({ ...departmentScope(req.user) }).populate('department', 'name').sort('financialYear').lean();
    const headers = ['FY', 'Department', 'Scheme', 'Period', 'Allocated (Rs)', 'Start', 'End', 'Status', 'Source'];
    const data = budgets.map((b) => [b.financialYear, b.department.name, b.scheme, b.period, b.allocatedAmount, b.startDate, b.endDate, b.status, b.source || '']);
    sendCsv(res, 'budgets', toCsv(headers, data));
  })
);

module.exports = router;