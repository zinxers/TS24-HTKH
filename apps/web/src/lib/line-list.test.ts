import { expect, it } from 'vitest';
import { lineList } from './line-list';

it('lineList: tối đa 10 số, còn lại gộp', () => {
  expect(lineList([2])).toBe('2');
  expect(lineList([2, 4])).toBe('2, 4');
  const n = (k: number) => Array.from({ length: k }, (_, i) => i + 1);
  expect(lineList(n(10))).toBe('1, 2, 3, 4, 5, 6, 7, 8, 9, 10');
  expect(lineList(n(11))).toBe('1, 2, 3, 4, 5, 6, 7, 8, 9, 10 và 1 dòng khác');
});
