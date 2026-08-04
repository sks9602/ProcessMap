import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import {
  API_PROXY_CONTEXT,
  APP_BASE_PATH,
  DEFAULT_BACKEND_URL,
  WEBSOCKET_PATH,
} from './proxyConfig';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    const backendUrl = env.VITE_BACKEND_URL || DEFAULT_BACKEND_URL;
    return {
      base: APP_BASE_PATH,
      server: {
        port: 3000,
        host: '0.0.0.0',
        proxy: {
          // Match API routes below the application context without capturing
          // similarly named frontend source modules.
          [API_PROXY_CONTEXT]: { target: backendUrl, changeOrigin: true },
          [WEBSOCKET_PATH]: { target: backendUrl, changeOrigin: true, ws: true },
        },
      },
      preview: {
        proxy: {
          [API_PROXY_CONTEXT]: { target: backendUrl, changeOrigin: true },
          [WEBSOCKET_PATH]: { target: backendUrl, changeOrigin: true, ws: true },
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
