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
  it('kiểm tag là bước đầu tiên, trước cả checkout', () => {
    expect(text.indexOf('^desktop-v')).toBeLessThan(text.indexOf('actions/checkout'));
  });
  it('ghim tauri-action theo commit SHA, gọi tauri qua pnpm', () => {
    expect(text).toMatch(/uses: tauri-apps\/tauri-action@[0-9a-f]{40} # v\d+\.\d+\.\d+\n/);
    expect(text).toMatch(/^ {10}tauriScript: pnpm tauri$/m);
  });
  it('mọi action ghim theo SHA (job này giữ khóa ký bản cập nhật)', () => {
    const uses = text.match(/uses: .*/g) ?? [];
    expect(uses).toHaveLength(6);
    for (const u of uses) expect(u).toMatch(/@[0-9a-f]{40} # \S+$/);
  });
  it('không chạy hai lần phát hành cùng tag song song', () => {
    expect(text).toMatch(/^concurrency:\n {2}group: release-desktop-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: false$/m);
  });
  it('dùng tauri-action, secret ký, chỉ job có contents: write', () => {
    expect(text).toContain('tauri-apps/tauri-action');
    expect(text).toContain('secrets.TAURI_SIGNING_PRIVATE_KEY');
    expect(text).toMatch(/^permissions: \{\}$/m);
    expect(text).toMatch(/^ {4}permissions:\n {6}contents: write$/m);
  });
  it('chờ duyệt ở Environment release-desktop', () => {
    expect(text).toMatch(/^ {4}environment: release-desktop$/m);
  });
  it('chỉ phát hành commit đã nằm trong main, kiểm trước khi chạy mã của repo', () => {
    expect(text).toMatch(/fetch-depth: 0/);
    const i = text.indexOf('git merge-base --is-ancestor "$GITHUB_SHA" origin/main');
    expect(i).toBeGreaterThan(text.indexOf('actions/checkout'));
    expect(i).toBeLessThan(text.indexOf('pnpm install'));
    expect(i).toBeLessThan(text.indexOf('actions/setup-node'));
  });
});
