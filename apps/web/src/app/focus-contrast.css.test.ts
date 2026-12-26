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

// GĐ 5 (2026-12-23): đo điểm ảnh, số đo ở docs/superpowers/specs/2026-12-22-impeccable-gd5-ket-qua.md.
describe('tương phản nền sáng và dấu chỗ đang đứng', () => {
  /** Khai báo của mọi luật có selector `sel`, gộp lại. */
  const rules = (file: string, sel: string) =>
    [...css(file).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((m) => m[1]!.split(/,(?![^(]*\))/).some((s) => s.trim() === sel))
      .map((m) => m[2])
      .join(' ');

  it.each(['.dock', '.rail'])('%s: kính khói riêng, sáng alpha .85', (sel) => {
    expect(rules('shell.css', sel)).toContain('--chrome: light-dark(rgba(98, 90, 82, 0.85)');
  });
  it('dock, rail: hover ở nền sáng tối đi, không làm chữ trắng nhạt', () => {
    expect(rules('shell.css', '.dock')).toContain('--chrome-hover: light-dark(rgba(0, 0, 0,');
  });
  it('AppBar giữ --chrome chung', () => {
    expect(rules('shell.css', '.topbar')).not.toContain('--chrome');
  });
  it.each([
    ['controls.css', '.popover button:focus-visible'],
    ['shell.css', '.p-row.on'],
    ['ts24.css', '.odoo-select-pop li[data-active]'],
    ['globals.css', '.field :is(input, select):focus-visible'],
  ])('%s: %s có viền --focus', (file, sel) => {
    const r = rules(file, sel);
    expect(r).toContain('outline: 2px solid var(--focus)');
    expect(r).not.toContain('outline: none');
  });
  it('hộp thoại form: chỉ ô đang nhập có vòng cam, không quầng quanh cả nhóm (trông như lỗi)', () => {
    expect(rules('dialogs.css', 'dialog.form-dialog .group:focus-within')).toContain('box-shadow: none');
  });
  it('menu nằm trong AppBar dùng màu focus của nội dung', () => {
    expect(rules('globals.css', '.topbar .popover')).toContain('--focus: var(--focus-content)');
  });
  it('ô KPI lỗi đang focus: viền --ink-2, không phải viền đỏ', () => {
    expect(rules('kpi.css', '.kin.invalid:focus-visible')).toContain('border-color: var(--ink-2)');
  });
  it.each(['.sch-state .text-btn', '.entry-foot .text-btn', '.trend-data summary', '.ts24-template-strip a'])('%s nằm thẳng trên panel: --ink gạch chân', (sel) => {
    expect(rules('globals.css', sel)).toMatch(/color: var\(--ink\);\s*text-decoration: underline/);
  });
  it('ts24.css không ghi đè màu link "Sửa template"', () => {
    expect(rules('ts24.css', '.ts24-template-strip a')).not.toContain('color:');
  });
  it('số đếm trên dock: nền tối ở giao diện sáng, chữ trắng đủ đậm cả khi dock đè bảng sáng', () => {
    expect(rules('shell.css', '.dock .badge')).toContain('background: light-dark(rgba(0, 0, 0,');
  });
  it('team.css không ghi đè màu "Xem bảng số"', () => {
    expect(rules('team.css', '.trend-data summary')).not.toContain('color:');
  });
  // Đo 2026-12-25: viền --line-2 của ô nhập chỉ 1.2:1 (sáng), 2:1 (tối); --line-input ≥ 3:1.
  it.each([
    ['kpi.css', '.kin'],
    ['kpi.css', '.import-text'],
    ['evaluation.css', '.ev-in'],
    ['evaluation.css', '.ev-pick'],
    ['evaluation.css', '.ev-work textarea'],
    ['reports.css', '.nf input'],
    ['reports.css', '.nf textarea'],
    ['ts24.css', '.ts24-card input'],
    ['ts24.css', '.ts24-card select'],
    ['ts24.css', '.ts24-card textarea'],
    ['ts24.css', '.ts24-card .odoo-select-btn'],
    ['ts24.css', '.ts24-partner select'],
  ])('%s: %s có viền --line-input', (file, sel) => {
    expect(rules(file, sel)).toMatch(/border: [\d.]+px solid var\(--line-input\)/);
  });
  it('TS24: chữ gợi ý --muted, dấu * --ink', () => {
    expect(rules('ts24.css', '.ts24-card :is(input, textarea)::placeholder')).toMatch(/color: var\(--muted\);\s*opacity: 1/);
    expect(rules('ts24.css', '.ts24-req')).toContain('color: var(--ink)');
  });
  it('lựa chọn bị khóa ở hộp Tính lại: chỉ mờ ô chọn', () => {
    expect(rules('dialogs.css', 'dialog.confirm .recalc-opt[data-disabled]')).not.toContain('opacity');
    expect(rules('dialogs.css', 'dialog.confirm .recalc-opt[data-disabled] input')).toContain('opacity');
  });
  it('chữ phụ ô ghi nhớ đăng nhập dùng --l-muted', () => {
    expect(rules('login.css', '.login-remember small')).toContain('color: var(--l-muted)');
  });
});
