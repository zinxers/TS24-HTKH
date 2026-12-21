import { describe, expect, it } from 'vitest';
import { chunk } from './submit-batches';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('chunk', () => {
  it('650 phần tử chia 300 → 300, 300, 50', () => {
    expect(chunk(range(650), 300).map((b) => b.length)).toEqual([300, 300, 50]);
  });

  it('đúng 300 phần tử → 1 lượt', () => {
    expect(chunk(range(300), 300)).toHaveLength(1);
  });

  it('rỗng → []', () => {
    expect(chunk([], 300)).toEqual([]);
  });
});
