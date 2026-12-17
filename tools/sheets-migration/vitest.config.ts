import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: ['**/node_modules/**', '**/*.db.test.ts'],
    alias: { 'server-only': fileURLToPath(new URL('./src/server-only.stub.ts', import.meta.url)) },
  },
});
