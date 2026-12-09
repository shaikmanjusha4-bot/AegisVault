import net from 'node:net';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function findAvailablePort(startPort, host, maxPort = 5273) {
  return new Promise((resolve, reject) => {
    if (startPort > maxPort) {
      reject(new Error(`No available port found between 5173 and ${maxPort} on ${host}`));
      return;
    }

    const server = net.createServer();
    server.unref();
    server.on('error', () => {
      resolve(findAvailablePort(startPort + 1, host, maxPort));
    });
    server.listen(startPort, host, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

export default defineConfig(async ({ command }) => {
  const host = '127.0.0.1';
  const port = command === 'serve' ? await findAvailablePort(5173, host) : 5173;

  return {
    plugins: [react()],
    server: {
      host,
      port,
      strictPort: false,
      proxy: {
        '/api': {
          target: 'http://localhost:5000',
          changeOrigin: true,
        },
      },
    },
  };
});
