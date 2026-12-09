const mongoose = require('mongoose');
const Document = require('../models/Document');
const Share = require('../models/Share');

/**
 * Resolves the user's CURRENT effective access level for a document directly
 * from the database. Never trusts frontend state or cached tokens.
 *
 * Returns:
 * - { status: 400, error } if invalid document ID
 * - { status: 404, error } if document does not exist
 * - { status: 403, error, document } if user has no active permission
 * - { status: 200, document, accessLevel: 'OWNER' | 'ADMIN' | 'DOWNLOAD' | 'VIEW' }
 */
async function resolveDocumentAccess(documentId, user) {
  if (!mongoose.Types.ObjectId.isValid(documentId)) {
    return { status: 400, error: 'Invalid document ID' };
  }

  const document = await Document.findById(documentId).populate('ownerId', 'name email');
  if (!document) {
    return { status: 404, error: 'Document not found' };
  }

  const ownerIdStr = document.ownerId._id
    ? document.ownerId._id.toString()
    : document.ownerId.toString();

  if (ownerIdStr === user.id) {
    return { status: 200, document, accessLevel: 'OWNER' };
  }

  if (user.role === 'admin') {
    return { status: 200, document, accessLevel: 'ADMIN' };
  }

  // Always check active share in MongoDB so revocations take effect immediately
  const activeShare = await Share.findOne({
    documentId: document._id,
    recipientId: user.id,
    isActive: true,
  });

  if (activeShare) {
    return { status: 200, document, accessLevel: activeShare.permission };
  }

  return {
    status: 403,
    error: 'Forbidden: you do not have permission to access this document',
    document,
  };
}

function canView(accessLevel) {
  return ['OWNER', 'ADMIN', 'DOWNLOAD', 'VIEW'].includes(accessLevel);
}

function canDownload(accessLevel) {
  return ['OWNER', 'ADMIN', 'DOWNLOAD'].includes(accessLevel);
}

function canManageSharesOrDelete(accessLevel) {
  return ['OWNER', 'ADMIN'].includes(accessLevel);
}

module.exports = {
  resolveDocumentAccess,
  canView,
  canDownload,
  canManageSharesOrDelete,
};
