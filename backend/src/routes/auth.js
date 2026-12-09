const express = require('express');
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { appendAuditLog } = require('../services/auditService');
const { getEnv } = require('../config/env');

const router = express.Router();

const BCRYPT_ROUNDS = 12;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

function establishSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((regenErr) => {
      if (regenErr) return reject(regenErr);
      req.session.userId = userId;
      return req.session.save((saveErr) => {
        if (saveErr) return reject(saveErr);
        return resolve();
      });
    });
  });
}

function validatePassword(password) {
  if (typeof password !== 'string') {
    return 'Password must be a string';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters long';
  }
  if (password.length > 128) {
    return 'Password must not exceed 128 characters';
  }
  return null;
}

/**
 * POST /api/auth/register
 * Creates a standard 'user' account (ignores any client-supplied role) and starts a session.
 */
router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};

    if (typeof name !== 'string' || typeof email !== 'string') {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      return res.status(400).json({ error: passwordError });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const trimmedName = name.trim();

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Please provide a valid email address' });
    }

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      return res.status(400).json({ error: 'Name must be between 2 and 80 characters' });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const { ADMIN_EMAILS } = getEnv();
    const assignedRole = ADMIN_EMAILS.includes(normalizedEmail) ? 'admin' : 'user';

    // Never trust client-supplied role; only server-configured ADMIN_EMAILS can elevate.
    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      passwordHash,
      role: assignedRole,
    });

    await establishSession(req, user._id.toString());

    await appendAuditLog({
      actorId: user._id,
      actorEmail: user.email,
      action: 'AUTH_REGISTER',
      outcome: 'SUCCESS',
      details: 'User account registered',
      ipAddress: req.ip || '',
    });

    return res.status(201).json({ user: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/auth/login
 * Verifies credentials with bcrypt and regenerates session to prevent session fixation.
 */
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

    if (!user) {
      await appendAuditLog({
        actorEmail: normalizedEmail,
        action: 'AUTH_LOGIN_FAILED',
        outcome: 'FAILURE',
        details: 'Invalid credentials (unknown email)',
        ipAddress: req.ip || '',
      });
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      await appendAuditLog({
        actorId: user._id,
        actorEmail: user.email,
        action: 'AUTH_LOGIN_FAILED',
        outcome: 'FAILURE',
        details: 'Invalid password',
        ipAddress: req.ip || '',
      });
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    await establishSession(req, user._id.toString());

    await appendAuditLog({
      actorId: user._id,
      actorEmail: user.email,
      action: 'AUTH_LOGIN_SUCCESS',
      outcome: 'SUCCESS',
      details: 'User logged in',
      ipAddress: req.ip || '',
    });

    return res.status(200).json({ user: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/auth/logout
 * Destroys the server-side MongoDB session and clears the session cookie.
 */
router.post('/logout', (req, res, next) => {
  if (!req.session) {
    res.clearCookie('aegis.sid');
    return res.status(200).json({ message: 'Logged out successfully' });
  }

  const actorId = req.session.userId || null;

  return req.session.destroy(async (err) => {
    if (err) return next(err);
    if (actorId) {
      try {
        const user = await User.findById(actorId).lean();
        await appendAuditLog({
          actorId,
          actorEmail: user ? user.email : 'unknown',
          action: 'AUTH_LOGOUT',
          outcome: 'SUCCESS',
          details: 'Session destroyed',
          ipAddress: req.ip || '',
        });
      } catch (_auditErr) {
        // Non-blocking on logout response
      }
    }
    res.clearCookie('aegis.sid');
    return res.status(200).json({ message: 'Logged out successfully' });
  });
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated user's profile from MongoDB.
 */
router.get('/me', requireAuth, (req, res) => {
  return res.status(200).json({ user: req.user });
});

module.exports = router;
