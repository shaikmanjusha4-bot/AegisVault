const mongoose = require('mongoose');

async function connectDB(uri) {
  if (!uri) {
    throw new Error('MongoDB connection URI is missing.');
  }

  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });
    return mongoose.connection;
  } catch (err) {
    const rawMsg = err && err.message ? err.message : 'Unknown database connection error';
    if (/auth|bad auth/i.test(rawMsg)) {
      throw new Error(
        'MongoDB Atlas authentication failed. Verify your database username/password in backend/.env (URL-encode special characters like @, :, /, #).'
      );
    }
    if (/ENOTFOUND|ETIMEDOUT|ServerSelectionError|ECONNREFUSED/i.test(rawMsg)) {
      throw new Error(
        `Could not reach MongoDB Atlas (${rawMsg}). Check your cluster hostname and Atlas Network Access IP allowlist.`
      );
    }
    throw new Error(`MongoDB connection failed: ${rawMsg}`);
  }
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

function getGridFSBucket() {
  if (!mongoose.connection.db) {
    throw new Error('Database connection is not initialized.');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: 'vault_files',
  });
}

module.exports = { connectDB, disconnectDB, getGridFSBucket };
