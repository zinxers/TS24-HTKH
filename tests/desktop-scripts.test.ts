import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(
  readFileSync(new URL('../apps/desktop/package.json', import.meta.url), 'utf8'),
);

// `turbo dev` chạy mọi script `dev`: không để tauri dev (cần Rust) làm hủy web dev server.
describe('apps/desktop scripts', () => {
  it('không có script dev, chỉ có dev:desktop', () => {
    expect(pkg.scripts.dev).toBeUndefined();
    expect(pkg.scripts['dev:desktop']).toBe('tauri dev --config src-tauri/tauri.dev.conf.json');
  });
});
