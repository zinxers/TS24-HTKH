import { describe, expect, it } from 'vitest';
import { fitSize, jpegName } from './prepare-image';

describe('fitSize', () => {
  it('shrinks the long side to max', () => {
    expect(fitSize(4000, 3000, 1600)).toEqual({ w: 1600, h: 1200 });
    expect(fitSize(1000, 3000, 1600)).toEqual({ w: 533, h: 1600 });
  });

  it('keeps small images unchanged', () => {
    expect(fitSize(800, 600, 1600)).toEqual({ w: 800, h: 600 });
    expect(fitSize(1600, 900, 1600)).toEqual({ w: 1600, h: 900 });
  });
});

describe('jpegName', () => {
  it('switches the extension to .jpg', () => {
    expect(jpegName('0101234567.png')).toBe('0101234567.jpg');
    expect(jpegName('a.b.JPEG')).toBe('a.b.jpg');
    expect(jpegName('noext')).toBe('noext.jpg');
  });
});
