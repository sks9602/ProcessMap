export const DEFAULT_BACKEND_URL = 'http://127.0.0.1:18084';

// Match API routes only. A broad "/api" prefix also captures the frontend
// module /api.ts and leaves the application on a blank page.
export const API_PROXY_CONTEXT = '^/api(?:/|$)';
