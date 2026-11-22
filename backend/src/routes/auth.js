'use strict';
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { authenticate } = require('../middleware/auth');
const { wrap, audit } = require('../utils/helpers');

const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  department: u.department || null,
});

router.post(
  '/login',
  wrap(async (req, res) => {
    const { email, password, remember } = req.body || {};
    if (!email || !password) return res.status(400).json({ message: 'Email and password are required' });
    const user = await User.findOne({ email: String(email).toLowerCase().trim() })
      .select('+passwordHash')
      .populate('department', 'name code');
    const ok = user && user.active && (await bcrypt.compare(String(password), user.passwordHash));
    if (!ok) return res.status(401).json({ message: 'Invalid email or password' });
    user.lastLogin = new Date();
    await user.save();
    const token = jwt.sign({ sub: user._id, role: user.role }, process.env.JWT_SECRET, {
      expiresIn: remember === true ? '30d' : process.env.JWT_EXPIRES_IN || '8h',
    });
    req.user = user;
    await audit(req, 'LOGIN', 'User', user._id);
    res.json({ token, user: publicUser(user) });
  })
);

router.get('/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }));

router.post(
  '/change-password',
  authenticate,
  wrap(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < 8) {
      return res.status(400).json({ message: 'New password must be at least 8 characters' });
    }
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!(await bcrypt.compare(String(currentPassword || ''), user.passwordHash))) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }
    user.passwordHash = await bcrypt.hash(String(newPassword), 10);
    await user.save();
    await audit(req, 'UPDATE', 'User', user._id, null, { passwordChanged: true });
    res.json({ message: 'Password updated' });
  })
);

module.exports = router;
