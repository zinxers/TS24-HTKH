import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    passWithNoTests: true, // test của db đều cần Postgres: chạy bằng test:db
    exclude: [...configDefaults.exclude, '**/*.db.test.ts'],
    alias: { 'server-only': fileURLToPath(new URL('./src/server-only.stub.ts', import.meta.url)) },
  },
});
