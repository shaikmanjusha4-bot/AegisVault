const multer = require('multer');
const path = require('path');

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

// Allowlist of safe document & image MIME types (explicitly excludes HTML/SVG/executables)
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

function sanitizeFilename(rawName) {
  const base = path.basename(String(rawName || 'document'));
  // Strip control characters, quotes, and path-like characters
  const cleaned = base.replace(/[\r\n\t"\\/:*?<>|]+/g, '_').trim();
  return cleaned.slice(0, 200) || 'document';
}

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      const err = new Error(
        `Unsupported file type (${file.mimetype}). Allowed: PDF, TXT, CSV, JSON, PNG, JPEG, WEBP, DOCX, XLSX.`
      );
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

module.exports = { upload, sanitizeFilename, MAX_FILE_SIZE_BYTES, ALLOWED_MIME_TYPES };
