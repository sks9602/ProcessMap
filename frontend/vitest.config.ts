import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * Configures jsdom-based frontend unit and component tests.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: './test/setup.ts',
  },
});
