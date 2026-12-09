function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Route not found' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (process.env.NODE_ENV !== 'test') {
    console.error('[Error]', err.message);
  }

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: messages[0] || 'Validation error' });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid resource identifier' });
  }

  if (err.code === 11000) {
    return res.status(409).json({ error: 'Resource already exists' });
  }

  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File size exceeds the 10 MB limit' });
    }
    return res.status(400).json({ error: err.message || 'File upload error' });
  }

  const status = err.statusCode || 500;
  const message =
    status < 500 ? err.message : 'An unexpected internal error occurred';

  return res.status(status).json({ error: message });
}

module.exports = { notFoundHandler, errorHandler };
