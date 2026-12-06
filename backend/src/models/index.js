'use strict';
const mongoose = require('mongoose');
const { Schema } = mongoose;

const ROLES = ['admin', 'finance_officer', 'department_head'];
const ALL_ROLES = [...ROLES, 'owner'];
const CATEGORIES = ['Salaries', 'Operations', 'Capital', 'Procurement', 'Grants & Subsidies', 'Maintenance', 'Travel', 'Other'];
const ALERT_TYPES = ['Under-utilization', 'Overspending', 'Spike', 'Inactivity', 'Deviation'];

const departmentSchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, trim: true },
  },
  { timestamps: true }
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ALL_ROLES, required: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department' },
    active: { type: Boolean, default: true },
    lastLogin: Date,
    passwordChangedAt: Date,
  },
  { timestamps: true }
);
userSchema.pre('validate', function (next) {
  if (this.role === 'department_head' && !this.department) {
    this.invalidate('department', 'Department is required for a Department Head');
  }
  next();
});

const budgetSchema = new Schema(
  {
    financialYear: { type: String, required: true, match: /^\d{4}-\d{2}$/ }, // e.g. 2026-27
    period: { type: String, enum: ['annual', 'quarterly'], default: 'annual' },
    quarter: { type: Number, min: 1, max: 4 },
    department: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    scheme: { type: String, required: true, trim: true }, // project / scheme name
    allocatedAmount: { type: Number, required: true, min: 0 }, // rupees
    allocationDate: { type: Date, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: { type: String, enum: ['active', 'closed'], default: 'active' },
    source: { type: String, trim: true }, // citation of public data used
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);
budgetSchema.pre('validate', function (next) {
  if (this.endDate && this.startDate && this.endDate <= this.startDate) {
    this.invalidate('endDate', 'End date must be after start date');
  }
  if (this.period === 'quarterly' && !this.quarter) this.invalidate('quarter', 'Quarter is required for quarterly budgets');
  next();
});
budgetSchema.index({ department: 1, financialYear: 1, scheme: 1, period: 1, quarter: 1 }, { unique: true });

const expenditureSchema = new Schema(
  {
    budget: { type: Schema.Types.ObjectId, ref: 'Budget', required: true, index: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 }, // rupees
    category: { type: String, enum: CATEGORIES, required: true },
    date: { type: Date, required: true, index: true },
    description: { type: String, trim: true, maxlength: 500 },
    documentRef: { type: String, trim: true }, // voucher / bill number
    documentPath: String, // uploaded file name
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

const alertSchema = new Schema(
  {
    department: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    budget: { type: Schema.Types.ObjectId, ref: 'Budget', required: true, index: true },
    type: { type: String, enum: ALERT_TYPES, required: true },
    severity: { type: String, enum: ['Low', 'Medium', 'High', 'Critical'], required: true },
    message: { type: String, required: true },
    metrics: Schema.Types.Mixed,
    status: { type: String, enum: ['open', 'acknowledged', 'resolved'], default: 'open', index: true },
    autoResolved: { type: Boolean, default: false },
    timestamp: { type: Date, default: Date.now, index: true },
    acknowledgedAt: Date,
    acknowledgedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: Date,
  },
  { timestamps: true }
);

const auditLogSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User' },
  userName: String,
  action: { type: String, required: true }, // CREATE | UPDATE | DELETE | LOGIN | ...
  entity: { type: String, required: true },
  entityId: String,
  before: Schema.Types.Mixed,
  after: Schema.Types.Mixed,
  ip: String,
  timestamp: { type: Date, default: Date.now, index: true },
});

const settingSchema = new Schema({
  key: { type: String, unique: true, required: true },
  value: Schema.Types.Mixed,
});

module.exports = {
  ROLES,
  CATEGORIES,
  ALERT_TYPES,
  Department: mongoose.model('Department', departmentSchema),
  User: mongoose.model('User', userSchema),
  Budget: mongoose.model('Budget', budgetSchema),
  Expenditure: mongoose.model('Expenditure', expenditureSchema),
  Alert: mongoose.model('Alert', alertSchema),
  AuditLog: mongoose.model('AuditLog', auditLogSchema),
  Setting: mongoose.model('Setting', settingSchema),
};
