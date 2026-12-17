import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const rootEnvDir = path.resolve(__dirname, '../..');
  const { DACN2_SHIPPING_QUOTE_TARGET } = loadEnv(mode, rootEnvDir, 'DACN2_');
  return {
    envDir: rootEnvDir,
    plugins: [react()],
    build: {
      rollupOptions: {
        maxParallelFileOps: 2,
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api/v1/ai': {
          target: 'http://localhost:8000',
          changeOrigin: true,
        },
        ...(DACN2_SHIPPING_QUOTE_TARGET && {
          '/api/v1/shipping/quote': {
            target: DACN2_SHIPPING_QUOTE_TARGET,
            changeOrigin: true,
          },
        }),
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true,
        },
      },
    },
  };
});
