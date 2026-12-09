const User = require('../models/User');

/**
 * Verifies that the request has an active authenticated session and that
 * the user still exists in MongoDB. Always reads current role from the DB.
 */
async function requireAuth(req, res, next) {
  try {
    const userId = req.session && req.session.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const user = await User.findById(userId);
    if (!user) {
      // User no longer exists; destroy stale session
      req.session.destroy(() => {});
      return res.status(401).json({ error: 'Authentication required' });
    }

    req.user = user.toSafeJSON();
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Restricts access to users whose current DB role is in the allowed list.
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole };
