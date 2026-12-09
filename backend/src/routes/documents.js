const crypto = require('crypto');
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { upload, sanitizeFilename } = require('../middleware/upload');
const { getGridFSBucket } = require('../config/db');
const Document = require('../models/Document');
const Share = require('../models/Share');
const shareRoutes = require('./shares');
const { appendAuditLog } = require('../services/auditService');
const {
  resolveDocumentAccess,
  canView,
  canDownload,
  canManageSharesOrDelete,
} = require('../services/permissionService');

function getDocumentOwnerId(doc) {
  if (!doc || !doc.ownerId) return null;
  return doc.ownerId._id ? doc.ownerId._id : doc.ownerId;
}

async function logDocumentEvent(req, document, action, outcome, details) {
  await appendAuditLog({
    actorId: req.user.id,
    actorEmail: req.user.email,
    action,
    documentId: document ? document._id : null,
    documentOwnerId: getDocumentOwnerId(document),
    documentTitle: document ? document.title : null,
    outcome,
    details,
    ipAddress: req.ip || '',
  });
}

const router = express.Router();

// All document endpoints require authentication
router.use(requireAuth);

function uploadBufferToGridFS(bucket, buffer, filename, metadata) {
  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(filename, { metadata });
    uploadStream.on('error', reject);
    uploadStream.on('finish', () => resolve(uploadStream.id));
    uploadStream.end(buffer);
  });
}

const VALID_INLINE_PREVIEW_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function streamGridFSFile(req, res, next, document, disposition, includeFilename = true) {
  const bucket = getGridFSBucket();
  const safeName = sanitizeFilename(document.originalFilename);

  res.setHeader('Content-Type', document.mimeType);
  if (disposition === 'inline' && !includeFilename) {
    res.setHeader('Content-Disposition', 'inline');
  } else {
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`
    );
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Content-Security-Policy', "default-src 'none'");

  const downloadStream = bucket.openDownloadStream(document.gridfsFileId);

  downloadStream.on('error', (err) => {
    if (!res.headersSent) {
      if (err.code === 'ENOENT') {
        return res.status(404).json({ error: 'Stored file payload not found' });
      }
      return next(err);
    }
    return res.end();
  });

  req.on('close', () => {
    if (!downloadStream.destroyed) {
      downloadStream.destroy();
    }
  });

  return downloadStream.pipe(res);
}

/**
 * POST /api/documents
 * Uploads a private file into MongoDB GridFS and stores metadata linked to the owner.
 */
router.post('/', upload.single('file'), async (req, res, next) => {
  let uploadedGridFSId = null;

  try {
    if (!req.file) {
      return res.status(400).json({ error: 'A file is required for upload' });
    }

    const sanitizedFilename = sanitizeFilename(req.file.originalname);
    const rawTitle = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const title = rawTitle || sanitizedFilename;
    const description =
      typeof req.body.description === 'string' ? req.body.description.trim() : '';

    const sha256Checksum = crypto
      .createHash('sha256')
      .update(req.file.buffer)
      .digest('hex');

    const bucket = getGridFSBucket();
    uploadedGridFSId = await uploadBufferToGridFS(bucket, req.file.buffer, sanitizedFilename, {
      ownerId: req.user.id,
      mimeType: req.file.mimetype,
      sha256Checksum,
    });

    const doc = await Document.create({
      title,
      description,
      originalFilename: sanitizedFilename,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      gridfsFileId: uploadedGridFSId,
      sha256Checksum,
      ownerId: req.user.id,
    });

    await logDocumentEvent(
      req,
      doc,
      'DOC_UPLOAD',
      'SUCCESS',
      `Uploaded ${sanitizedFilename} (${req.file.size} bytes)`
    );

    return res.status(201).json({
      document: doc.toSafeJSON('OWNER'),
    });
  } catch (err) {
    // Clean up orphaned GridFS binary if metadata creation fails
    if (uploadedGridFSId) {
      try {
        await getGridFSBucket().delete(uploadedGridFSId);
      } catch (_cleanupErr) {
        // Ignore cleanup failure
      }
    }
    return next(err);
  }
});

/**
 * GET /api/documents
 * Lists documents owned by the user and documents actively shared with the user.
 */
router.get('/', async (req, res, next) => {
  try {
    const [ownedDocs, activeShares] = await Promise.all([
      Document.find({ ownerId: req.user.id })
        .populate('ownerId', 'name email')
        .sort({ createdAt: -1 }),
      Share.find({ recipientId: req.user.id, isActive: true })
        .populate({
          path: 'documentId',
          populate: { path: 'ownerId', select: 'name email' },
        })
        .sort({ updatedAt: -1 }),
    ]);

    const shared = activeShares
      .filter((s) => s.documentId)
      .map((s) => s.documentId.toSafeJSON(s.permission));

    let adminDocuments = [];
    if (req.user.role === 'admin') {
      const otherDocs = await Document.find({ ownerId: { $ne: req.user.id } })
        .populate('ownerId', 'name email')
        .sort({ createdAt: -1 });
      adminDocuments = otherDocs.map((d) => d.toSafeJSON('ADMIN'));
    }

    return res.status(200).json({
      owned: ownedDocs.map((d) => d.toSafeJSON('OWNER')),
      shared,
      adminDocuments,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/documents/:id
 * Returns document metadata after verifying current DB permission.
 */
router.get('/:id', async (req, res, next) => {
  try {
    const access = await resolveDocumentAccess(req.params.id, req.user);
    if (access.status !== 200) {
      if (access.status === 403 && access.document) {
        await logDocumentEvent(
          req,
          access.document,
          'DOC_ACCESS_DENIED',
          'DENIED',
          'Denied metadata access (missing or revoked permission)'
        );
      }
      return res.status(access.status).json({ error: access.error });
    }

    return res.status(200).json({
      document: access.document.toSafeJSON(access.accessLevel),
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/documents/:id/view
 * Streams the private GridFS file inline for authorized VIEW, DOWNLOAD, OWNER, or ADMIN users.
 */
router.get('/:id/view', async (req, res, next) => {
  try {
    const access = await resolveDocumentAccess(req.params.id, req.user);
    if (access.status !== 200) {
      if (access.status === 403 && access.document) {
        await logDocumentEvent(
          req,
          access.document,
          'DOC_ACCESS_DENIED',
          'DENIED',
          'Denied inline view (missing or revoked permission)'
        );
      }
      return res.status(access.status).json({ error: access.error });
    }

    if (!canView(access.accessLevel)) {
      await logDocumentEvent(
        req,
        access.document,
        'DOC_ACCESS_DENIED',
        'DENIED',
        'Denied inline view (view permission required)'
      );
      return res.status(403).json({ error: 'Forbidden: view permission required' });
    }

    // Prevent VIEW-only users from using /view on non-inline binary formats (e.g. DOCX/XLSX)
    // where browsers trigger an automatic file download instead of inline preview.
    if (
      access.accessLevel === 'VIEW' &&
      !VALID_INLINE_PREVIEW_MIME_TYPES.has(access.document.mimeType)
    ) {
      await logDocumentEvent(
        req,
        access.document,
        'DOC_ACCESS_DENIED',
        'DENIED',
        `Denied inline view for non-previewable format (${access.document.mimeType}) with VIEW-only access`
      );
      return res.status(403).json({
        error: 'Forbidden: this file format requires DOWNLOAD permission to open',
      });
    }

    await logDocumentEvent(
      req,
      access.document,
      'DOC_VIEW',
      'SUCCESS',
      `Viewed document with ${access.accessLevel} access`
    );

    const includeFilename = access.accessLevel !== 'VIEW';
    return streamGridFSFile(req, res, next, access.document, 'inline', includeFilename);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/documents/:id/download
 * Streams the private GridFS file as attachment only for DOWNLOAD, OWNER, or ADMIN users.
 */
router.get('/:id/download', async (req, res, next) => {
  try {
    const access = await resolveDocumentAccess(req.params.id, req.user);
    if (access.status !== 200) {
      if (access.status === 403 && access.document) {
        await logDocumentEvent(
          req,
          access.document,
          'DOC_ACCESS_DENIED',
          'DENIED',
          'Denied download (missing or revoked permission)'
        );
      }
      return res.status(access.status).json({ error: access.error });
    }

    if (!canDownload(access.accessLevel)) {
      await logDocumentEvent(
        req,
        access.document,
        'DOC_ACCESS_DENIED',
        'DENIED',
        `Denied download (user has ${access.accessLevel} permission only)`
      );
      return res.status(403).json({ error: 'Forbidden: download permission required' });
    }

    await logDocumentEvent(
      req,
      access.document,
      'DOC_DOWNLOAD',
      'SUCCESS',
      `Downloaded document with ${access.accessLevel} access`
    );

    return streamGridFSFile(req, res, next, access.document, 'attachment');
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/documents/:id
 * Deletes document metadata and its private GridFS binary. Only OWNER or ADMIN allowed.
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const access = await resolveDocumentAccess(req.params.id, req.user);
    if (access.status !== 200) {
      if (access.status === 403 && access.document) {
        await logDocumentEvent(
          req,
          access.document,
          'DOC_ACCESS_DENIED',
          'DENIED',
          'Denied delete (non-owner/non-admin)'
        );
      }
      return res.status(access.status).json({ error: access.error });
    }

    if (!canManageSharesOrDelete(access.accessLevel)) {
      await logDocumentEvent(
        req,
        access.document,
        'DOC_ACCESS_DENIED',
        'DENIED',
        `Denied delete (user has ${access.accessLevel} access)`
      );
      return res.status(403).json({ error: 'Forbidden: only owners or admins can delete documents' });
    }

    const bucket = getGridFSBucket();
    try {
      await bucket.delete(access.document.gridfsFileId);
    } catch (err) {
      if (err.code !== 'ENOENT') {
        throw err;
      }
    }

    await Share.deleteMany({ documentId: access.document._id });
    await Document.deleteOne({ _id: access.document._id });

    await logDocumentEvent(
      req,
      access.document,
      'DOC_DELETE',
      'SUCCESS',
      `Deleted document (${access.accessLevel})`
    );

    return res.status(200).json({ message: 'Document deleted successfully' });
  } catch (err) {
    return next(err);
  }
});

router.use('/:id/shares', shareRoutes);

module.exports = router;
