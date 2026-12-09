const { validateServerEnv } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { createApp } = require('./app');

async function startServer() {
  const env = validateServerEnv();
  await connectDB(env.MONGODB_URI);
  console.log('Connected to MongoDB Atlas');

  const { app } = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`AegisVault API running on http://localhost:${env.PORT}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${env.PORT} is already in use. Stop the other process or change PORT in backend/.env.`);
    } else {
      console.error('Express server error:', err.message);
    }
    process.exit(1);
  });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}. Shutting down AegisVault server...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start AegisVault server:', err.message);
  process.exit(1);
});
