import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: {
    __ARA_SUPABASE_URL__: JSON.stringify(''),
    __ARA_SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(''),
    __ARA_VERSION__: JSON.stringify('test'),
    __ARA_E2E__: 'false'
  },
  test: {
    include: ['src/**/*.test.js', 'server/**/*.test.js'],
    environment: 'node',
    setupFiles: ['tests/setup.js'],
    restoreMocks: true
  }
});
