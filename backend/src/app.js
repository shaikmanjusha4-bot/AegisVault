const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('mongoose');

const { getEnv } = require('./config/env');
const authRoutes = require('./routes/auth');
const documentRoutes = require('./routes/documents');
const auditRoutes = require('./routes/audit');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp(options = {}) {
  const env = getEnv();
  const app = express();

  // Trust reverse proxy headers in production (for secure cookies behind Render/Railway/Nginx)
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(helmet());

  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    })
  );

  app.use(express.json({ limit: '100kb' }));

  const store =
    options.sessionStore ||
    MongoStore.create({
      clientPromise:
        mongoose.connection.readyState === 1
          ? Promise.resolve(mongoose.connection.getClient())
          : mongoose.connection.asPromise().then((conn) => conn.getClient()),
      collectionName: 'sessions',
      ttl: 60 * 60 * 24, // 24 hours
    });

  app.use(
    session({
      name: 'aegis.sid',
      secret: env.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      store,
      cookie: {
        httpOnly: true,
        sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 1000 * 60 * 60 * 24, // 24 hours
      },
    })
  );

  app.get('/api/health', (req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'aegisvault-api',
      dbConnected: mongoose.connection.readyState === 1,
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/audit', auditRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, sessionStore: store };
}

module.exports = { createApp };
