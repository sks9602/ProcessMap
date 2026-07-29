import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { API_PROXY_CONTEXT, DEFAULT_BACKEND_URL } from './proxyConfig';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    const backendUrl = env.VITE_BACKEND_URL || DEFAULT_BACKEND_URL;
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        proxy: {
          // Match API routes only. A broad "/api" prefix also captures the
          // frontend module /api.ts and leaves the application on a blank page.
          [API_PROXY_CONTEXT]: { target: backendUrl, changeOrigin: true },
          '/ws': { target: backendUrl, changeOrigin: true, ws: true },
        },
      },
      preview: {
        proxy: {
          [API_PROXY_CONTEXT]: { target: backendUrl, changeOrigin: true },
          '/ws': { target: backendUrl, changeOrigin: true, ws: true },
        },
      },
      plugins: [react()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
