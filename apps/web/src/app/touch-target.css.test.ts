import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = dirname(fileURLToPath(import.meta.url));
const css = (file: string) => readFileSync(join(dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const TOUCH = '@media (max-width: 767px), (pointer: coarse)';

/** Nội dung mọi khối bắt đầu bằng `head` (đếm ngoặc). */
function blocks(text: string, head: string): string {
  let out = '';
  for (let at = text.indexOf(`${head} {`); at >= 0; at = text.indexOf(`${head} {`, at + 1)) {
    const start = text.indexOf('{', at) + 1;
    let end = start;
    for (let depth = 1; depth > 0; end++) depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0;
    out += text.slice(start, end - 1);
  }
  return out;
}
/** Mọi khai báo của selector `sel`, gộp lại. */
const rules = (text: string, sel: string) =>
  [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1]!.split(/,(?![^(]*\))/).some((s) => s.trim() === sel))
    .map((m) => m[2])
    .join(' ');
const touch = (file: string, sel: string) => rules(blocks(css(file), TOUCH), sel);

describe('vùng chạm 44px: màn dưới 768px hoặc màn chạm', () => {
  it.each([
    ['controls.css', '.chip'],
    ['controls.css', '.icon-btn'],
    ['controls.css', '.popover button'],
    ['controls.css', '.toast > button'],
    ['dialogs.css', '.dialog-x'],
    ['globals.css', '.text-btn'],
    ['shell.css', '.dock a'],
    ['shell.css', '.ask'],
    ['kpi.css', '.kin'],
    ['team.css', '.fu-card summary'],
    ['team.css', '.trend-data summary'],
    ['team.css', '.team-table thead button'],
    ['team.css', '.team-table tbody .name button'],
    ['reports.css', '.pick select'],
    ['reports.css', '.nf input'],
    ['reports.css', 'details.items summary'],
    ['schedule.css', '.sch-chip'],
    ['schedule.css', '.hol-card .btn'],
    ['schedule.css', '.sch-table td button'],
    ['evaluation.css', '.ev-in'],
    ['evaluation.css', '.ev-pick'],
    ['evaluation.css', '.ev-table .text-btn'],
    ['evaluation.css', '.ev-teams .text-btn'],
    ['ts24.css', '.ts24-card input:not([type=checkbox], [type=radio], [type=file])'],
    ['ts24.css', '.ts24-card select'],
    ['ts24.css', '.ts24-card .odoo-select-btn'],
    ['ts24.css', '.ts24-partner select'],
    ['ts24.css', '.ts24-fetch .btn'],
    ['ts24.css', '.ts24-ro'],
    ['ts24.css', 'label.ts24-tk-main'],
    ['ts24.css', '.link-btn'],
    ['ts24.css', '.odoo-select-pop li'],
    ['ts24.css', '.ts24-template-strip a'],
  ])('%s: %s', (file, sel) => expect(touch(file, sel)).toContain('min-height: 44px'));

  it('gợi ý phím Enter ẩn trên màn chạm', () => {
    expect(touch('kpi.css', '.entry-foot .key-hint')).toContain('display: none');
  });

  it('nút biểu tượng đủ 44px cả chiều ngang', () => {
    expect(touch('controls.css', '.icon-btn')).toContain('min-width: 44px');
    expect(touch('controls.css', '.toast > button')).toContain('min-width: 44px');
    expect(touch('dialogs.css', '.dialog-x')).toContain('min-width: 44px');
  });

  it('cột nút của bảng đủ rộng cho nút 44px cộng đệm ô', () => {
    // Hai nút + đệm 6px mỗi bên; một nút + đệm 6px mỗi bên.
    expect(touch('kpi.css', '.entry-table col.c-x')).toContain('width: 100px');
    expect(touch('accounts.css', '.accounts-table col.c-actions')).toContain('width: 56px');
  });

  it('thanh đáy điện thoại: 7 nút 46px sát nhau, vừa màn 375px', () => {
    const narrow = blocks(css('shell.css'), '@media (max-width: 767px)');
    expect(rules(narrow, '.rail')).toContain('gap: 0');
    expect(rules(narrow, '.rail a')).toContain('width: 46px');
  });

  it('dấu "!" của ô lệch 40 giờ không chặn cú bấm vào ô', () => {
    expect(rules(css('schedule.css'), '.sch-table td.bad::after')).toContain('pointer-events: none');
  });

  it('ô của form Template cao 44px theo hàng giữa; nút chữ trong nhãn tối thiểu 24px', () => {
    expect(touch('ts24.css', '.ts24-f')).toContain('grid-template-rows: 24px 44px 18px');
    expect(touch('ts24.css', '.ts24-f-st .text-btn')).toContain('min-height: 24px');
  });

  it('cảnh báo lịch xuống dòng thì cao theo chữ, có đệm dọc nên không dính nhau', () => {
    expect(touch('globals.css', '.text-btn')).toContain('height: auto');
    expect(touch('schedule.css', '.sch-warn .text-btn')).toContain('padding: 12px 0');
  });

  it('ô lịch: nút lấp kín ô ở mọi cỡ, viền hover và focus vẽ vào trong', () => {
    const text = css('schedule.css');
    expect(rules(text, '.sch-table td:has(> button)')).toMatch(/height: 1px;.*padding: 0/);
    expect(rules(text, '.sch-table td button')).toContain('height: 100%');
    expect(rules(text, '.sch-table td button')).toContain('padding: 6px 3px');
    expect(rules(text, '.sch-table td button:hover')).toContain('outline-offset: -2px');
    expect(rules(text, '.sch-table td button:focus-visible')).toContain('outline-offset: -2px');
  });
});

describe('ô đang focus không bị che, không tràn ngang', () => {
  it('html chừa chỗ cho rail (375px) và dock (1440px) cố định ở đáy', () => {
    expect(rules(css('globals.css'), 'html')).toContain('scroll-padding-bottom: 92px');
  });

  it('bảng ảnh dưới 640px: ô Khách hiện lại, chiếm trọn hàng khi cần chọn hoặc kiểm tra khách', () => {
    const narrow = rules(blocks(css('ts24.css'), '@media (max-width: 640px)'), '.ts24-batch td.c-khach:has(.ts24-partner)');
    expect(narrow).toContain('display: block');
    expect(narrow).toContain('grid-column: 1 / -1');
  });

  it('thẻ ảnh dưới 640px hiện số dòng: hộp xác nhận nhắc theo số', () => {
    const narrow = blocks(css('ts24.css'), '@media (max-width: 640px)');
    expect(rules(narrow, '.ts24-batch td.c-no')).not.toContain('display: none');
  });

  it('dock dưới 768px: khung trong cuộn, nền kính đứng yên', () => {
    const narrow = blocks(css('shell.css'), '@media (max-width: 767px)');
    expect(rules(narrow, '.dock')).not.toContain('overflow-x: auto');
    expect(rules(narrow, '.dock-in')).toContain('overflow-x: auto');
  });

  it('bảng lịch dưới 768px chừa chỗ cho cột Họ tên dính trái (130px)', () => {
    const pad = /scroll-padding-left: (\d+)px/.exec(rules(blocks(css('schedule.css'), '@media (max-width: 767px)'), '.sch-wrap'));
    expect(Number(pad?.[1])).toBeGreaterThan(130);
  });

  it('320px: tiêu đề cột và "Nhiều mức" của bảng tổng được xuống dòng', () => {
    const narrow = blocks(css('kpi.css'), '@media (max-width: 360px)');
    expect(rules(narrow, '.sum-table th.num')).toContain('white-space: normal');
    expect(rules(narrow, '.sum-table td.multi')).toContain('white-space: normal');
  });
});
