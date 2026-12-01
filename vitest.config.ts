import { defineConfig } from 'vitest/config';

// Mỗi test chạy một tiến trình depcruise: máy nặng tải có thể quá 5 giây mặc định.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 } });
