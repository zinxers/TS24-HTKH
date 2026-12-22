import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = dirname(fileURLToPath(import.meta.url));
const css = (name: string) => readFileSync(join(dir, name), 'utf8');

describe('vòng focus chung', () => {
  // Luật riêng tắt outline và chỉ để bóng cam 35% (khoảng 1.4:1): phải rơi về :focus-visible của globals.css.
  it.each([
    ['globals.css', '.text-btn:focus-visible'],
    ['controls.css', '.icon-btn:focus-visible'],
  ])('%s không ghi đè %s', (file, sel) => {
    expect(css(file)).not.toContain(sel);
  });
  it('không file CSS nào vẽ vòng focus bằng --accent', () => {
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.css')))
      expect(css(f), f).not.toMatch(/:focus-visible[^{}]*\{[^}]*outline:[^;}]*--accent/);
  });
  it('vùng thả file có viền focus rõ, không chỉ bóng mờ', () => {
    expect(css('ts24.css')).toMatch(/\.ts24-drop:has\(input:focus-visible\) \{ outline: 2px solid var\(--focus\)/);
  });
  it('globals.css có vòng chung 2px --focus', () => {
    expect(css('globals.css')).toMatch(/(^|\n):focus-visible \{\s*outline: 2px solid var\(--focus\)/);
  });
});

describe('chữ gợi ý', () => {
  it('ô dán Excel dùng --muted, không mờ', () => {
    const r = css('kpi.css').match(/\.import-text::placeholder \{([^}]*)\}/)?.[1] ?? '';
    expect(r).toContain('color: var(--muted)');
    expect(r).toContain('opacity: 1');
  });
  it('ô đăng nhập dùng --l-muted', () => {
    expect(css('login.css')).toMatch(/\.login-input input::placeholder \{[^}]*var\(--l-muted\)/);
  });
});

// Đo 2026-12-22: --link sáng trên panel chỉ 3.6:1.
it('nút chữ ở đầu trang dùng --ink và gạch chân', () => {
  const r = css('globals.css').match(/\.page-actions \.text-btn \{([^}]*)\}/)?.[1] ?? '';
  expect(r).toContain('color: var(--ink)');
  expect(r).toContain('text-decoration: underline');
});

// Người dùng chọn 2026-12-22: panel sáng cam đậm 3.8:1 (cam cũ 1.8:1); thanh kính khói và toast tối nên dùng trắng.
describe('màu vòng focus theo nền', () => {
  const text = css('globals.css');
  it('nội dung: cam đậm ở sáng', () => {
    expect(text).toContain('--focus-content: light-dark(#a8330d, #f68b5f);');
    expect(text).toContain('--focus: var(--focus-content);');
  });
  it('thanh kính khói và toast: trắng ở sáng', () => {
    expect(text).toMatch(/\.topbar,\s*\.rail,\s*\.dock,\s*\.toast \{\s*--focus: light-dark\(#ffffff, #f68b5f\);/);
  });
  it('hộp thoại nằm trong AppBar về màu của nội dung', () => {
    expect(text).toMatch(/\.topbar dialog \{\s*--focus: var\(--focus-content\);/);
  });
});
