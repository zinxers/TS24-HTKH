import { strFromU8, strToU8, Zip, ZipDeflate, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { openZip } from './unzip';

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

/** Vị trí bản ghi đầu tiên có chữ ký này. */
function find(zip: Uint8Array, signature: number): number {
  const v = view(zip);
  for (let i = 0; i + 4 <= zip.length; i++) if (v.getUint32(i, true) === signature) return i;
  throw new Error('không thấy bản ghi');
}

/** Sửa kích thước gốc khai báo trong danh mục (zip chỉ có một mục). */
function patchOriginalSize(zip: Uint8Array, size: number): Uint8Array {
  view(zip).setUint32(find(zip, 0x02014b50) + 24, size, true);
  return zip;
}

/** Sửa số mục khai báo ở bản ghi cuối. */
function patchCount(zip: Uint8Array, count: number): Uint8Array {
  const end = find(zip, 0x06054b50);
  view(zip).setUint16(end + 8, count, true);
  view(zip).setUint16(end + 10, count, true);
  return zip;
}

/** Zip ghi kiểu luồng: kích thước nằm sau dữ liệu (data descriptor), header cục bộ ghi 0. */
function streamedZip(name: string, text: string): Uint8Array {
  const chunks: Uint8Array[] = [];
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    chunks.push(chunk);
  });
  const entry = new ZipDeflate(name);
  zip.add(entry);
  entry.push(strToU8(text), true);
  zip.end();
  return Uint8Array.from(chunks.flatMap((c) => Array.from(c)));
}

describe('openZip', () => {
  it('chỉ giải nén mục được hỏi: mục lớn không hỏi tới thì không sao', () => {
    const read = openZip(zipSync({ a: strToU8('x'), b: new Uint8Array(3000) }), 1000);
    expect(strFromU8(read('a')!)).toBe('x');
    expect(read('khong-co')).toBeUndefined();
  });

  it('khai báo nhỏ, giải nén ra lớn → ném theo byte thật', () => {
    const zip = patchOriginalSize(zipSync({ a: new Uint8Array(2_000_000) }), 10);
    expect(() => openZip(zip, 1_000_000)('a')).toThrow('quá lớn');
  });

  it('trần tính chung cho mọi mục đã đọc', () => {
    const read = openZip(zipSync({ a: new Uint8Array(600), b: new Uint8Array(600) }), 1000);
    read('a');
    expect(() => read('b')).toThrow('quá lớn');
  });

  it('trần tính cả mục không nén', () => {
    expect(() => openZip(zipSync({ a: new Uint8Array(1001) }, { level: 0 }), 1000)('a')).toThrow('quá lớn');
  });

  it('khai báo quá 1000 mục, hoặc danh mục trỏ ra ngoài file → ném ngay', () => {
    expect(() => openZip(patchCount(zipSync({ a: strToU8('x') }), 5000), 1000)).toThrow('quá nhiều mục');
    expect(() => openZip(patchCount(zipSync({ a: strToU8('x') }), 3), 1000)).toThrow('Không phải file xlsx');
  });

  it('mục không nén (level 0) và zip dạng luồng có data descriptor đều đọc được', () => {
    expect(strFromU8(openZip(zipSync({ a: strToU8('abc') }, { level: 0 }), 1000)('a')!)).toBe('abc');
    expect(strFromU8(openZip(streamedZip('a', 'abc'), 1000)('a')!)).toBe('abc');
  });

  it('nội dung lớn hơn một khúc đẩy vào vẫn ghép đúng', () => {
    const data = Uint8Array.from({ length: 200_000 }, (_, i) => (i * i * 31 + (i >> 7)) & 255);
    expect(openZip(zipSync({ a: data }), 300_000)('a')).toEqual(data);
  });

  it('không phải zip → ném', () => {
    expect(() => openZip(new Uint8Array([1, 2, 3]), 1000)).toThrow('Không phải file xlsx');
  });
});
