import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = dirname(fileURLToPath(import.meta.url));
const css = (name: string) => readFileSync(join(dir, name), 'utf8');

// Tên token Mốc 8 (alias tới 13b). File trong CLEAN không được dùng chúng.
const LEGACY = [
  '--bg', '--group', '--label', '--secondary', '--separator', '--accent-hover', '--on-accent', '--ring',
  '--danger', '--on-danger', '--danger-bg', '--success', '--shell', '--on-shell', '--on-shell-muted',
  '--shell-hover', '--shell-focus', '--row-hover', '--skeleton', '--skeleton-hi', '--shadow-color',
  '--shadow-edge', '--shadow-lift', '--spark-fill', '--tile-icon-bg', '--login-art-a', '--login-art-b',
  '--login-title', '--login-art-sub',
];
// Mốc 13b xong: mọi file CSS trong app/ đều sạch.
const CLEAN = readdirSync(dir).filter((f) => f.endsWith('.css'));

/** Khối khai báo của rule đầu tiên có đúng selector `sel`. */
const rule = (text: string, sel: string) => {
  const i = text.indexOf(`${sel} {`);
  return i < 0 ? '' : text.slice(i, text.indexOf('}', i));
};

describe('token cũ', () => {
  it.each(CLEAN)('%s không dùng token cũ', (name) => {
    const text = css(name);
    const used = LEGACY.filter((t) => new RegExp(`var\\(${t}[,)]`).test(text));
    expect(used).toEqual([]);
  });

  // Class không còn TSX nào dùng (RowMenu dùng .popover/.items).
  it.each(CLEAN)('%s không còn rule .field-err, .menu, .menu-row', (name) => {
    expect(css(name)).not.toMatch(/\.(field-err|menu-row|menu)\b(?!-)/);
  });

  // Style inline trong .tsx (style={{ color: 'var(--label)' }}, fill="var(--…)") cũng không được dùng token cũ.
  const SRC = join(dir, '..');
  const TSX = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
  it('quét được file .tsx', () => expect(TSX.length).toBeGreaterThan(50));
  it.each(TSX)('%s không dùng token cũ', (name) => {
    const text = readFileSync(join(SRC, name), 'utf8');
    expect(LEGACY.filter((t) => new RegExp(`var\\(${t}[,)]`).test(text))).toEqual([]);
  });

  it('globals.css không khai báo token cũ', () => {
    const text = css('globals.css');
    expect(LEGACY.filter((t) => text.includes(`  ${t}:`))).toEqual([]);
  });
});

describe('bộ bề mặt chung', () => {
  it('.content h1 dùng trọng số 600', () => {
    const text = css('globals.css');
    expect(rule(text, '.content h1')).toContain('font-weight: 600');
    const all = [...text.matchAll(/\.content h1 \{[^}]*\}/g)].map((m) => m[0]);
    expect(all.some((r) => r.includes('font-weight: 700'))).toBe(false);
  });

  it('chip chọn bằng aria-selected dùng --solid', () => {
    expect(css('controls.css')).toMatch(/\.chip\[aria-selected='true'\][^{]*\{[^}]*var\(--solid\)/);
  });

  it('team.css không tự tô chip chọn', () => {
    expect(css('team.css')).not.toContain(".tabs .chip[aria-selected");
  });

  // .content p (globals.css) tô chữ --muted và mạnh hơn selector một class: khối cảnh báo là <p> phải có tiền tố .content.
  it.each([
    ['reports.css', '.content .rc-warn {'],
    ['ts24.css', '.content .ts24-warn {'],
  ])('%s: khối cảnh báo dạng <p> thắng .content p', (file, sel) => {
    expect(css(file)).toContain(sel);
  });

  it('schedule.css: chữ <p> trong cảnh báo lịch là --ink, thắng .content p', () => {
    expect(rule(css('schedule.css'), '.content .sch-warn p')).toContain('color: var(--ink)');
  });

  // FormDialog render trong .content (AccountsScreen…), nên <p class="error"> cũng bị .content p đè.
  it('globals.css: .error thắng .content p', () => {
    expect(css('globals.css')).toMatch(/\.error,\s*\.content \.error \{[^}]*color: var\(--ink\)/);
  });

  // --green sáng trên kính chỉ 2.3:1 (đo 2026-12-15), dưới 3:1 cho ký hiệu.
  it('kpi.css: dấu ✓ "Vừa gửi" không dùng --green', () => {
    expect(rule(css('kpi.css'), '.sent-row .tick')).not.toContain('var(--green)');
  });

  // Review 13b: ô dính (sticky) phải đặc cả ở dòng tổng và khi hover, kẻo chữ cuộn ngang hiện xuyên.
  it('dòng tổng đối soát: ô dính nền đặc', () => {
    expect(rule(css('reports.css'), '.rc-table tr.sum td')).toContain('var(--card-solid)');
  });

  it('hover hàng: ô dính (tên team, cột đầu đối soát) nền đặc', () => {
    const text = css('accounts.css');
    const i = text.indexOf('.team-table tbody tr:hover .name');
    expect(i).toBeGreaterThan(-1);
    expect(text.slice(i, text.indexOf('}', i))).toContain('var(--card-solid)');
  });

  it('action sheet ≤640px: chữ mục thường không dùng teal (--accent ~3.6:1)', () => {
    const text = css('controls.css');
    const sheet = text.slice(text.indexOf('@media (max-width: 640px)'));
    expect(sheet.slice(0, sheet.indexOf('@media (prefers-reduced-motion'))).not.toMatch(/\.popover button[^{]*\{[^}]*color: var\(--accent\)/);
  });

  it('nút đỏ dùng --red-strong', () => {
    const r = rule(css('controls.css'), '.btn-danger');
    expect(r).toContain('var(--red-strong)');
    expect(r).toContain('var(--on-red)');
  });
});
