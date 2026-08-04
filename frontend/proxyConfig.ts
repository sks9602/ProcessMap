export const DEFAULT_BACKEND_URL = 'http://127.0.0.1:18084';

/** Shared browser and backend context path for the ProcessMap application. */
export const APP_CONTEXT_PATH = '/prcm';
export const APP_BASE_PATH = `${APP_CONTEXT_PATH}/`;
export const API_BASE_PATH = `${APP_CONTEXT_PATH}/api`;
export const WEBSOCKET_PATH = `${APP_CONTEXT_PATH}/ws`;

// Match API routes below the application context without capturing similarly
// named frontend source modules.
export const API_PROXY_CONTEXT = `^${API_BASE_PATH}(?:/|$)`;
