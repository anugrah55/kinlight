import { defineConfig } from 'vitest/config';

// tests run plain TypeScript in Node; the Cloudflare plugin is only for the app build
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
