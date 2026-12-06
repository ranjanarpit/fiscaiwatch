'use strict';
/**
 * Site owner: a recovery login that can list accounts and reset their email or password.
 * It can do nothing else (every other route refuses the owner role in the authenticate middleware).
 */
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { User } = require('../models');
const { authenticateOwner, authorize } = require('../middleware/auth');
const { wrap, isId, audit } = require('../utils/helpers');
const { emailError, passwordError } = require('../utils/validators');

router.get(
  '/users',
  authenticateOwner,
  authorize('owner'),
  wrap(async (req, res) => {
    res.json(await User.find({ role: { $ne: 'owner' } }).populate('department', 'name code').sort('name').lean());
  })
);

router.put(
  '/users/:id/credentials',
  authenticateOwner,
  authorize('owner'),
  wrap(async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'Invalid id' });
    const { email, password } = req.body || {};
    if (!email && !password) return res.status(400).json({ message: 'Enter a new email, a new password, or both' });
    const user = await User.findById(req.params.id).populate('department', 'name code');
    if (!user || user.role === 'owner') return res.status(404).json({ message: 'User not found' });

    const nextEmail = email ? String(email).trim().toLowerCase() : user.email;
    const badEmail = emailError(nextEmail, user.role, user.department);
    if (badEmail) return res.status(400).json({ message: badEmail });
    if (password) {
      const badPw = passwordError(password);
      if (badPw) return res.status(400).json({ message: badPw });
    }

    const before = { email: user.email };
    user.email = nextEmail;
    if (password) user.passwordHash = await bcrypt.hash(String(password), 10);
    user.passwordChangedAt = new Date(); // signs out every session issued before now
    await user.save();
    await audit(req, 'UPDATE', 'Credentials', user._id, before, { email: user.email, passwordChanged: !!password });
    res.json({ message: 'Credentials updated. Their current sessions have been signed out.' });
  })
);

module.exports = router;