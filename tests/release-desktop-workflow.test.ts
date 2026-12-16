import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const text = readFileSync(
  new URL('../.github/workflows/release-desktop.yml', import.meta.url),
  'utf8',
);

// Không có thư viện YAML trong repo: kiểm bằng văn bản, workflow giữ khối `on:` và `permissions:` gốc đơn giản.
const block = (name: string) => text.match(new RegExp(`^${name}:\\n((?:[ \\t]+.*\\n|\\n)*)`, 'm'))?.[1] ?? '';

describe('release-desktop.yml', () => {
  it('chỉ chạy với tag desktop-v*, không với v*', () => {
    const on = block('on');
    expect(on).toMatch(/push:\n\s+tags: \['desktop-v\*'\]\n/);
    expect(on).not.toContain('branches');
    expect(on).not.toMatch(/'v\*'/);
  });
  it('kiểm tag đúng X.Y.Z trước khi build', () => {
    expect(text).toContain('^desktop-v[0-9]+\\.[0-9]+\\.[0-9]+$');
    expect(text.indexOf('^desktop-v')).toBeLessThan(text.indexOf('tauri-apps/tauri-action'));
  });
  it('dùng tauri-action, secret ký, chỉ job có contents: write', () => {
    expect(text).toContain('tauri-apps/tauri-action');
    expect(text).toContain('secrets.TAURI_SIGNING_PRIVATE_KEY');
    expect(block('permissions')).not.toContain('write');
    expect(text).toMatch(/^ {4}permissions:\n {6}contents: write$/m);
  });
});
