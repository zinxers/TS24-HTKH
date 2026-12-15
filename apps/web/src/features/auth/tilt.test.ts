import { describe, expect, it } from 'vitest';
import { tiltFor } from './tilt';

const rect = { left: 100, top: 50, width: 580, height: 530 };

describe('tiltFor', () => {
  it('giữa thẻ: phẳng', () => {
    expect(tiltFor(390, 315, rect)).toEqual({ rx: 0, ry: 0 });
  });
  it('góc trên trái: ngả về phía con trỏ, tối đa 6°', () => {
    expect(tiltFor(100, 50, rect)).toEqual({ rx: 6, ry: -6 });
  });
  it('góc dưới phải: ngược lại', () => {
    expect(tiltFor(680, 580, rect)).toEqual({ rx: -6, ry: 6 });
  });
  it('con trỏ ra ngoài thẻ: không vượt 6°', () => {
    expect(tiltFor(-500, 2000, rect)).toEqual({ rx: -6, ry: -6 });
  });
});
