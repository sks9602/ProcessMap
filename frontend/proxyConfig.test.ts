import { describe, expect, it } from 'vitest';
import {
  API_BASE_PATH,
  API_PROXY_CONTEXT,
  APP_BASE_PATH,
  APP_CONTEXT_PATH,
  DEFAULT_BACKEND_URL,
  WEBSOCKET_PATH,
} from './proxyConfig';

describe('Vite backend proxy configuration', () => {
  const apiRoute = new RegExp(API_PROXY_CONTEXT);

  it('uses the local backend port as the durable default', () => {
    expect(DEFAULT_BACKEND_URL).toBe('http://127.0.0.1:18084');
  });

  it('proxies API routes without intercepting the frontend api.ts module', () => {
    expect(APP_CONTEXT_PATH).toBe('/prcm');
    expect(APP_BASE_PATH).toBe('/prcm/');
    expect(API_BASE_PATH).toBe('/prcm/api');
    expect(WEBSOCKET_PATH).toBe('/prcm/ws');
    expect(apiRoute.test('/prcm/api/projects')).toBe(true);
    expect(apiRoute.test('/prcm/api')).toBe(true);
    expect(apiRoute.test('/prcm/api.ts')).toBe(false);
    expect(apiRoute.test('/api/projects')).toBe(false);
  });
});
