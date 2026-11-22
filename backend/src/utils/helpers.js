'use strict';
const mongoose = require('mongoose');
const { AuditLog } = require('../models');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const isId = (v) => mongoose.Types.ObjectId.isValid(v);

/** Writes an audit-trail row. Never throws - auditing must not break the request. */
async function audit(req, action, entity, entityId, before, after) {
  try {
    await AuditLog.create({
      user: req.user && req.user._id,
      userName: req.user && req.user.name,
      action,
      entity,
      entityId: entityId && String(entityId),
      before: before && JSON.parse(JSON.stringify(before)),
      after: after && JSON.parse(JSON.stringify(after)),
      ip: req.ip,
    });
  } catch (e) {
    console.error('audit failed', e.message);
  }
}

function pick(obj, keys) {
  const out = {};
  keys.forEach((k) => {
    if (obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
}

function parsePaging(query, defaultLimit = 20) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

module.exports = { wrap, isId, audit, pick, parsePaging };
