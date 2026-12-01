import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cropSquare, resizeAvatar } from './resize-image';

const UNREADABLE = 'Không đọc được ảnh, hãy chọn ảnh khác';
const file = (size = 10) => Object.defineProperty(new File(['x'], 'a.png', { type: 'image/png' }), 'size', { value: size });

let calls: string[];
let sizes: number[];
let qualities: unknown[];
const bitmap = { width: 400, height: 200, close: vi.fn() };
const decode = vi.fn();

beforeEach(() => {
  calls = [];
  sizes = [50_000];
  qualities = [];
  bitmap.close.mockReset();
  decode.mockReset().mockResolvedValue(bitmap);
  vi.stubGlobal('createImageBitmap', decode);
  const ctx = {
    fillStyle: '',
    fillRect: (...a: number[]) => calls.push(`nền ${ctx.fillStyle} ${a.join(' ')}`),
    drawImage: (_b: unknown, ...a: number[]) => calls.push(`vẽ ${a.join(' ')}`),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb, type, quality) => {
    qualities.push(quality);
    cb(new Blob([new Uint8Array(sizes.length > 1 ? sizes.shift()! : sizes[0]!)], { type }));
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('cropSquare', () => {
  it.each([
    [400, 200, { sx: 100, sy: 0, size: 200 }],
    [200, 400, { sx: 0, sy: 100, size: 200 }],
    [256, 256, { sx: 0, sy: 0, size: 256 }],
  ])('%i×%i', (w, h, expected) => expect(cropSquare(w, h)).toEqual(expected));
});

describe('resizeAvatar', () => {
  it('tô nền trắng rồi mới vẽ phần vuông giữa, xuất JPEG', async () => {
    const blob = await resizeAvatar(file());
    expect(calls).toEqual(['nền #fff 0 0 256 256', 'vẽ 100 0 200 200 0 0 256 256']);
    expect(blob.type).toBe('image/jpeg');
    expect(blob.size).toBe(50_000);
    expect(decode.mock.calls[0]![1]).toEqual({ imageOrientation: 'from-image' });
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('trên 10 MB: báo lỗi, không giải mã; đúng 10 MB thì nhận', async () => {
    await expect(resizeAvatar(file(10 * 1024 * 1024 + 1))).rejects.toThrow('Ảnh tối đa 10 MB');
    expect(decode).not.toHaveBeenCalled();
    await expect(resizeAvatar(file(10 * 1024 * 1024))).resolves.toBeInstanceOf(Blob);
  });

  it('không giải mã được: báo lỗi', async () => {
    decode.mockRejectedValue(new DOMException('The source image could not be decoded.'));
    await expect(resizeAvatar(file())).rejects.toThrow(UNREADABLE);
  });

  it('quá 100 KB thì giảm chất lượng', async () => {
    sizes = [150_000, 90_000];
    expect((await resizeAvatar(file())).size).toBe(90_000);
    expect(Number(qualities[1])).toBeLessThan(Number(qualities[0]));
  });

  it('giảm hết mức vẫn quá 100 KB: báo lỗi', async () => {
    sizes = [150_000];
    await expect(resizeAvatar(file())).rejects.toThrow(UNREADABLE);
  });

  it('trình duyệt không xuất được JPEG: báo lỗi', async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((cb) => cb(null));
    await expect(resizeAvatar(file())).rejects.toThrow(UNREADABLE);
  });
});
