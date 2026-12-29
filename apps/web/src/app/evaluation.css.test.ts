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
