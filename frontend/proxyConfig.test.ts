import { describe, expect, it } from 'vitest';
import { API_PROXY_CONTEXT, DEFAULT_BACKEND_URL } from './proxyConfig';

describe('Vite backend proxy configuration', () => {
  const apiRoute = new RegExp(API_PROXY_CONTEXT);

  it('uses the local backend port as the durable default', () => {
    expect(DEFAULT_BACKEND_URL).toBe('http://127.0.0.1:18084');
  });

  it('proxies API routes without intercepting the frontend api.ts module', () => {
    expect(apiRoute.test('/api/projects')).toBe(true);
    expect(apiRoute.test('/api')).toBe(true);
    expect(apiRoute.test('/api.ts')).toBe(false);
  });
});
