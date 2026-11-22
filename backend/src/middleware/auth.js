'use strict';
const jwt = require('jsonwebtoken');
const { User } = require('../models');

/** Verifies the Bearer token and loads the (active) user. */
async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Authentication required' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).populate('department', 'name code');
    if (!user || !user.active) return res.status(401).json({ message: 'Account not found or disabled' });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

/** Role-based access control: authorize('admin', 'finance_officer') */
const authorize = (...roles) => {
  const middleware = (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'You do not have permission to perform this action' });
    }
    next();
  };
  middleware.roles = roles; // read by test/permissions.test.js
  return middleware;
};

/** Department Heads are limited to their own department; Admin / Finance Officer see everything. */
function departmentScope(user, field = 'department') {
  if (user.role === 'department_head') return { [field]: user.department._id || user.department };
  return {};
}

module.exports = { authenticate, authorize, departmentScope };