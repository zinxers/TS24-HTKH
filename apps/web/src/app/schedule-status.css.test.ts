import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = dirname(fileURLToPath(import.meta.url));
const css = (name: string) => readFileSync(join(dir, name), 'utf8');
const text = css('schedule.css');
/** Mọi khối khai báo có `sel` trong danh sách selector, gộp lại. */
const rules = (sel: string) =>
  [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').split(',').some((s) => s.trim() === sel))
    .map((m) => m[2])
    .join(' ');

describe('màu trạng thái trang lịch: đỏ chỉ dành cho lỗi hệ thống', () => {
  it('schedule.css không dùng --red', () => {
    expect(text).not.toMatch(/--red\b/);
  });

  it('cảnh báo và "có thay đổi" dùng --amber', () => {
    expect(rules('.sch-warn')).toContain('var(--amber-bg)');
    expect(rules('.sch-warn')).toContain('solid var(--amber)');
    expect(rules('.sch-chip.changed')).toContain('var(--amber-bg)');
    expect(rules('.sch-status')).not.toContain('background'); // trạng thái không giống nút chọn phiên bản bên cạnh
    expect(rules('.sch-status.changed::before')).toContain('var(--amber)');
  });

  it('hết cảnh báo khi danh sách đang mở: giấu khung vàng trống nhưng vẫn giữ chỗ', () => {
    expect(rules('.sch-warn:empty')).toContain('visibility: hidden');
  });

  // --amber sáng trên nền ô chỉ 2.3:1 (đo 2026-12-22), dưới 3:1; --ink ≥ 9.4:1 ở cả hai giao diện.
  it('viền ô lệch 40h và chú giải dùng --ink', () => {
    expect(rules('.sch-table td.bad')).toContain('var(--ink)');
    expect(rules('.sch-legend i.bad')).toContain('solid var(--ink)');
  });

  it('team.css, home.css không dùng --red: chưa gửi và giảm so kỳ trước không phải lỗi', () => {
    expect(css('team.css')).not.toMatch(/--red\b/);
    expect(css('home.css')).not.toMatch(/--red\b/);
  });
});

describe('bảng gọn từ 1024px', () => {
  const wide = text.slice(text.indexOf('@media (min-width: 1024px)'));
  it('chữ gọn không đọc lặp, chữ đủ vẫn còn cho trình đọc', () => {
    expect(wide).toContain("content: attr(data-s) / ''");
    expect(wide).not.toMatch(/\[data-s\][^{]*\{[^}]*display: none/);
  });
  it('cột ngày co theo khung', () => {
    expect(wide).toMatch(/col\.c-day \{ width: auto !important; \}/);
  });
});

describe('không cắt nội dung', () => {
  it('in trang lịch: khung bảng bỏ giới hạn cao và cuộn', () => {
    expect(text).toMatch(/@media print \{\s*\.sch-wrap \{ max-height: none; overflow: visible; \}/);
  });

  it('chú thích lối tắt trang chủ được xuống dòng', () => {
    const d = [...css('home.css').matchAll(/\n\.home-link \.d \{([^}]*)\}/g)].map((m) => m[1]).join(' ');
    expect(d).toContain('var(--fs-small)');
    expect(d).not.toMatch(/nowrap|ellipsis|hidden/);
  });
});

describe('khoảng cách', () => {
  it('chip phiên bản không còn lề dưới nên thẳng hàng với chip trạng thái', () => {
    expect(rules('.sch-bar .chips')).toContain('margin: 0');
  });

  it('chú thích dưới bảng, biểu đồ cách khung 12px', () => {
    expect(css('globals.css')).toMatch(/\.content :is\(\.table-wrap, \.scroll-x, \.sch-wrap, \.trend\) \+ p \{ margin-top: 12px; \}/);
  });
});
