const express = require('express');
const { requireAuth } = require('../middleware/auth');
const AuditLog = require('../models/AuditLog');
const { verifyAuditChain } = require('../services/auditService');
const {
  resolveDocumentAccess,
  canManageSharesOrDelete,
} = require('../services/permissionService');

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/audit
 * Admins see all audit logs across the vault.
 * Document owners see audit logs only for documents they own.
 */
router.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const filter = req.user.role === 'admin' ? {} : { documentOwnerId: req.user.id };

    if (typeof req.query.action === 'string' && req.query.action.trim()) {
      filter.action = req.query.action.trim();
    }

    const [logs, integrity] = await Promise.all([
      AuditLog.find(filter).sort({ sequence: -1 }).limit(limit),
      verifyAuditChain(),
    ]);

    return res.status(200).json({
      logs: logs.map((l) => l.toSafeJSON()),
      integrity,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/audit/documents/:id
 * Returns audit logs for a specific document. Only OWNER or ADMIN allowed.
 */
router.get('/documents/:id', async (req, res, next) => {
  try {
    const access = await resolveDocumentAccess(req.params.id, req.user);
    if (access.status !== 200) {
      return res.status(access.status).json({ error: access.error });
    }

    if (!canManageSharesOrDelete(access.accessLevel)) {
      return res.status(403).json({
        error: 'Forbidden: only document owners or admins can view document audit logs',
      });
    }

    const [logs, integrity] = await Promise.all([
      AuditLog.find({ documentId: access.document._id }).sort({ sequence: -1 }).limit(200),
      verifyAuditChain(),
    ]);

    return res.status(200).json({
      logs: logs.map((l) => l.toSafeJSON()),
      integrity,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
