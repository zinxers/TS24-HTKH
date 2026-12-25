import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'reports.css'), 'utf8');
const rule = (sel: string) => {
  const i = text.indexOf(`${sel} {`);
  return i < 0 ? '' : text.slice(i, text.indexOf('}', i));
};

// Ô Kỳ phải thẳng hàng với chip: .chips có margin-bottom 12px nên .pick canh giữa và bỏ margin đó.
describe('reports.css: hàng .pick', () => {
  it('.pick canh giữa theo chiều dọc', () => expect(rule('.pick')).toContain('align-items: center'));
  it('.pick .chips không có margin-bottom', () => expect(rule('.pick .chips')).toContain('margin-bottom: 0'));
  it('nhãn Kỳ nằm cạnh ô chọn', () => {
    const r = rule('.pick label');
    expect(r).toContain('display: flex');
    expect(r).toContain('gap: 8px');
  });
  it('ô chọn cao 32px như chip, giữ min/max width', () => {
    const r = rule('.pick select');
    expect(r).toContain('height: 32px');
    expect(r).toContain('min-width: 220px');
    expect(r).toContain('max-width: 100%');
  });
});

// Đo 2026-12-25: --muted kèm opacity .55 dưới 4.5:1.
it('số 0 ở Đối soát dùng --muted, không mờ thêm', () => {
  const r = rule('.rc-table td.z');
  expect(r).toContain('color: var(--muted)');
  expect(r).not.toContain('opacity');
});

it('cảnh báo đối soát là cảnh báo nghiệp vụ: màu hổ phách, đỏ chỉ cho lỗi hệ thống', () => {
  const r = rule('.content .rc-warn');
  expect(r).toContain('background: var(--amber-bg)');
  expect(r).toContain('border-left: 3px solid var(--amber)');
  expect(text).not.toMatch(/--red\b/);
});
