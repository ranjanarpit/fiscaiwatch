'use strict';
const jwt = require('jsonwebtoken');
const { User } = require('../models');

const FORBIDDEN = { message: 'You do not have permission to perform this action' };

/**
 * Verifies the Bearer token and loads the (active) user.
 * wantOwner = false (normal routes): the site owner is refused everywhere.
 * wantOwner = true  (owner routes):  only the site owner gets in; anyone else sees a plain 404.
 */
async function verify(req, res, next, wantOwner) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Authentication required' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).populate('department', 'name code');
    if (!user || !user.active) return res.status(401).json({ message: 'Account not found or disabled' });
    // A credential reset ends every session that was issued before it.
    if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
      return res.status(401).json({ message: 'Your credentials were changed. Please sign in again.' });
    }
    const isOwner = user.role === 'owner';
    if (wantOwner && !isOwner) return res.status(404).json({ message: 'Endpoint not found' });
    if (!wantOwner && isOwner) return res.status(403).json(FORBIDDEN);
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

const authenticate = (req, res, next) => verify(req, res, next, false);
const authenticateOwner = (req, res, next) => verify(req, res, next, true);

/** Role-based access control: authorize('admin', 'finance_officer') */
const authorize = (...roles) => {
  const middleware = (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json(FORBIDDEN);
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

module.exports = { authenticate, authenticateOwner, authorize, departmentScope };