import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'evaluation.css'), 'utf8');

it('hàng "Không đánh giá" dùng màu chữ phụ, không làm mờ (opacity 0.4 chỉ còn 2,4:1)', () => {
  expect(css).not.toContain('opacity');
  expect(css).toMatch(/tr\.off :is\(\.ev-sum, \.ev-tot, \.ev-gc\) \{[^}]*color: var\(--muted\)/);
});

it('màn hẹp: mỗi nhóm "chưa gửi" một hàng, chữ không bị ép xuống dòng', () => {
  const narrow = css.slice(css.indexOf('@media (max-width: 767px) {'));
  expect(narrow).toMatch(/\.ev-teams \.sch-status \{[^}]*flex-basis: 100%/);
});

it('thẻ điểm màn hẹp: tên và điểm nhóm đứng trên các ô của nhóm đó', () => {
  const narrow = css.slice(css.indexOf('@media (max-width: 767px) {'));
  const order = (sel: string) => Number(new RegExp(`${sel.replaceAll('.', '\\.')} \\{[^}]*order: (\\d)`).exec(narrow)?.[1]);
  expect(['.ev-sum.g1', '.ev-table .g1', '.ev-sum.g2', '.ev-table .g2', '.ev-sum.g3', '.ev-table .g3'].map(order)).toEqual([1, 2, 3, 4, 5, 6]);
});
