const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const ENV_PATH = path.resolve(__dirname, '../../.env');

if (fs.existsSync(ENV_PATH)) {
  dotenv.config({ path: ENV_PATH });
}

const DEFAULT_SESSION_PLACEHOLDER = 'replace_with_a_long_random_secret_at_least_32_chars';

function getEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  return {
    NODE_ENV: nodeEnv,
    PORT: Number(process.env.PORT) || 5000,
    CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    MONGODB_URI: (process.env.MONGODB_URI || '').trim(),
    SESSION_SECRET:
      process.env.SESSION_SECRET ||
      (nodeEnv === 'test' ? 'aegisvault-test-session-secret-key-32chars' : ''),
    ADMIN_EMAILS: (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  };
}

function hasAtlasPlaceholders(uri) {
  return /<(username|password|cluster)>/i.test(uri);
}

function validateServerEnv() {
  const env = getEnv();

  if (!fs.existsSync(ENV_PATH) && !env.MONGODB_URI) {
    throw new Error(
      'Missing backend/.env file. Copy backend/.env.example to backend/.env and fill in your real MongoDB Atlas MONGODB_URI and SESSION_SECRET.'
    );
  }

  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required. Add it to backend/.env (see backend/.env.example).');
  }

  if (hasAtlasPlaceholders(env.MONGODB_URI)) {
    throw new Error(
      'MONGODB_URI in backend/.env still contains template placeholders (<username>, <password>, or <cluster>). Replace them with your real MongoDB Atlas credentials.'
    );
  }

  if (!/^mongodb(\+srv)?:\/\//i.test(env.MONGODB_URI)) {
    throw new Error(
      'MONGODB_URI must start with "mongodb+srv://" or "mongodb://". Check your MongoDB Atlas connection string in backend/.env.'
    );
  }

  if (!env.SESSION_SECRET || env.SESSION_SECRET === DEFAULT_SESSION_PLACEHOLDER) {
    throw new Error(
      'SESSION_SECRET in backend/.env must be replaced with a real random secret (at least 32 characters).'
    );
  }

  if (env.SESSION_SECRET.length < 32) {
    throw new Error('SESSION_SECRET is required and must be at least 32 characters long.');
  }

  return env;
}

module.exports = { ENV_PATH, getEnv, validateServerEnv };
