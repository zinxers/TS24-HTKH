import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Máy yếu: mỗi quy tắc dưới đây chặn một nguồn giật đã đo ngày 2026-12-26 (số đo ở DESIGN.md).
const dir = dirname(fileURLToPath(import.meta.url));
const css = (name: string) => readFileSync(join(dir, name), 'utf8');

describe('hiệu năng trên máy yếu', () => {
  it('panel dùng ảnh nền mờ sẵn, không blur trực tiếp', () => {
    const s = css('shell.css');
    for (const rule of s.match(/\.panel::before \{[^}]*\}/g)!) expect(rule).not.toMatch(/backdrop-filter:\s*blur/);
    expect(s).toMatch(/\.panel-bg \{[^}]*clip-path: inset\(0 round var\(--r-panel\)\)/);
    // position: fixed, không phải background-attachment: fixed (vẽ lại mỗi khung hình).
    expect(s).toMatch(/\.panel-bg::before \{[^}]*position: fixed[^}]*wallpaper-blur\.webp/);
    expect(s).not.toMatch(/background-attachment:\s*fixed/);
  });

  it('nền sau hộp thoại chỉ phủ tối, không blur cả màn hình', () => {
    expect(css('dialogs.css').match(/dialog::backdrop \{[^}]*\}/)![0]).not.toContain('backdrop-filter');
  });

  it('hiệu ứng vào trang không animate filter', () => {
    expect(css('motion.css')).not.toMatch(/filter:\s*blur/);
  });
});
