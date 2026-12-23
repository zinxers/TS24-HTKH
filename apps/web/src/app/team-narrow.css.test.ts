import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'team.css'), 'utf8');
const narrow = css.slice(css.indexOf('@media (max-width: 640px)'), css.indexOf('@media (prefers-reduced-motion'));

// Mẫu duyệt 2026-12-23: chấm 8 ngày xuống dòng dưới tên, thẻ team một hàng.
describe('/team ở màn hẹp', () => {
  it('bảng theo dõi không cuộn ngang, chấm chiếm trọn hàng', () => {
    expect(narrow).toMatch(/\.fu-table \{ min-width: 0; \}/);
    expect(narrow).toMatch(/\.fu-table td:last-child \{[^}]*grid-column: 1 \/ -1/);
  });
  it('thẻ team bỏ ảnh, cao 56px', () => {
    expect(narrow).toMatch(/\.team-cards \.team-card-art[^{]*\{ display: none; \}/);
    expect(narrow).toMatch(/\.team-cards \.team-card \{[^}]*min-height: 56px/);
  });
});

// Tên team dài một dòng chiếm hết khung 375px: Trưởng phòng không thấy số nào (GĐ 5, P1).
describe('bảng Tổng quan phòng ở màn hẹp', () => {
  it('tên xuống dòng và bảng không ép rộng 620px', () => {
    expect(narrow).toMatch(/\.team-table \.name \{[^}]*white-space: normal/);
    expect(narrow).toMatch(/\.team-table\.narrow \{ min-width: 0; \}/);
  });
});
