const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Share = require('../models/Share');
const { appendAuditLog } = require('../services/auditService');
const {
  resolveDocumentAccess,
  canManageSharesOrDelete,
} = require('../services/permissionService');

const router = express.Router({ mergeParams: true });

const VALID_PERMISSIONS = new Set(['VIEW', 'DOWNLOAD']);

function getOwnerId(doc) {
  if (!doc || !doc.ownerId) return null;
  return doc.ownerId._id ? doc.ownerId._id : doc.ownerId;
}

async function logShareEvent(req, document, action, outcome, details, targetUser = null) {
  await appendAuditLog({
    actorId: req.user.id,
    actorEmail: req.user.email,
    action,
    documentId: document ? document._id : null,
    documentOwnerId: getOwnerId(document),
    documentTitle: document ? document.title : null,
    targetUserId: targetUser ? targetUser._id : null,
    targetEmail: targetUser ? targetUser.email : null,
    outcome,
    details,
    ipAddress: req.ip || '',
  });
}

/**
 * GET /api/documents/:id/shares
 * Lists active shares for a document. Only OWNER or ADMIN allowed.
 */
router.get('/', async (req, res, next) => {
  try {
    const access = await resolveDocumentAccess(req.params.id, req.user);
    if (access.status !== 200) {
      return res.status(access.status).json({ error: access.error });
    }

    if (!canManageSharesOrDelete(access.accessLevel)) {
      await logShareEvent(
        req,
        access.document,
        'SHARE_DENIED',
        'DENIED',
        'Unauthorized attempt to view share list'
      );
      return res.status(403).json({
        error: 'Forbidden: only owners or admins can view document shares',
      });
    }

    const shares = await Share.find({
      documentId: access.document._id,
      isActive: true,
    })
      .populate('recipientId', 'name email')
      .sort({ updatedAt: -1 });

    return res.status(200).json({
      shares: shares.map((s) => s.toSafeJSON()),
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/documents/:id/shares
 * Grants or updates VIEW / DOWNLOAD permission for a registered user.
 * Only OWNER or ADMIN allowed.
 */
router.post('/', async (req, res, next) => {
  try {
    const access = await resolveDocumentAccess(req.params.id, req.user);
    if (access.status !== 200) {
      return res.status(access.status).json({ error: access.error });
    }

    if (!canManageSharesOrDelete(access.accessLevel)) {
      await logShareEvent(
        req,
        access.document,
        'SHARE_DENIED',
        'DENIED',
        'Unauthorized attempt to share document'
      );
      return res.status(403).json({
        error: 'Forbidden: only owners or admins can share documents',
      });
    }

    const { email, permission } = req.body || {};

    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ error: 'Recipient email is required' });
    }

    if (typeof permission !== 'string' || !VALID_PERMISSIONS.has(permission)) {
      return res.status(400).json({ error: 'Permission must be VIEW or DOWNLOAD' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const recipient = await User.findOne({ email: normalizedEmail });
    if (!recipient) {
      return res.status(404).json({ error: 'No registered user found with that email' });
    }

    const ownerIdStr = access.document.ownerId._id
      ? access.document.ownerId._id.toString()
      : access.document.ownerId.toString();

    if (recipient._id.toString() === ownerIdStr) {
      return res.status(400).json({ error: 'Document owner already has full access' });
    }

    const share = await Share.findOneAndUpdate(
      {
        documentId: access.document._id,
        recipientId: recipient._id,
      },
      {
        $set: {
          grantedById: req.user.id,
          permission,
          isActive: true,
          revokedAt: null,
          revokedById: null,
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
      }
    ).populate('recipientId', 'name email');

    await logShareEvent(
      req,
      access.document,
      'SHARE_GRANT',
      'SUCCESS',
      `Granted ${permission} permission`,
      recipient
    );

    return res.status(200).json({
      share: share.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/documents/:id/shares/:recipientId
 * Immediately revokes a recipient's access to the document.
 * Only OWNER or ADMIN allowed.
 */
router.delete('/:recipientId', async (req, res, next) => {
  try {
    const access = await resolveDocumentAccess(req.params.id, req.user);
    if (access.status !== 200) {
      return res.status(access.status).json({ error: access.error });
    }

    if (!canManageSharesOrDelete(access.accessLevel)) {
      await logShareEvent(
        req,
        access.document,
        'SHARE_DENIED',
        'DENIED',
        'Unauthorized attempt to revoke share'
      );
      return res.status(403).json({
        error: 'Forbidden: only owners or admins can revoke access',
      });
    }

    const { recipientId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(recipientId)) {
      return res.status(400).json({ error: 'Invalid recipient ID' });
    }

    const revokedShare = await Share.findOneAndUpdate(
      {
        documentId: access.document._id,
        recipientId,
        isActive: true,
      },
      {
        $set: {
          isActive: false,
          revokedAt: new Date(),
          revokedById: req.user.id,
        },
      },
      { new: true }
    );

    if (!revokedShare) {
      return res.status(404).json({ error: 'Active share not found for this user' });
    }

    const revokedUser = await User.findById(recipientId).select('email _id').lean();
    await logShareEvent(
      req,
      access.document,
      'SHARE_REVOKE',
      'SUCCESS',
      'Revoked share access immediately',
      revokedUser || { _id: recipientId, email: null }
    );

    return res.status(200).json({
      message: 'Access revoked immediately',
      recipientId,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
