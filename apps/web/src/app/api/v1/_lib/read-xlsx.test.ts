import { ValidationError } from '@ts24-htkh/core';
import { describe, expect, it } from 'vitest';
import { readXlsx } from './read-xlsx';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MAX = 4 * 1024 * 1024;
const post = (body: BodyInit, type = XLSX) => new Request('http://localhost/x', { method: 'POST', headers: { 'content-type': type }, body });

describe('readXlsx', () => {
  it('đúng loại, đúng cỡ: trả nguyên byte', async () => {
    expect([...(await readXlsx(post(new Uint8Array([1, 2, 3])), MAX))]).toEqual([1, 2, 3]);
  });
  it('sai Content-Type → ValidationError', async () => {
    await expect(readXlsx(post(new Uint8Array([1]), 'text/csv'), MAX)).rejects.toThrow(new ValidationError('Chỉ nhận file Excel .xlsx'));
  });
  it('quá cỡ → ValidationError nêu giới hạn', async () => {
    await expect(readXlsx(post(new Uint8Array(MAX + 1)), MAX)).rejects.toThrow(new ValidationError('File quá lớn (tối đa 4 MB)'));
  });
  it('lỗi đọc khác giữ nguyên, không đổi thành "quá lớn"', async () => {
    const body = new ReadableStream({ start: (c) => c.error(new TypeError('đứt mạng')) });
    const req = new Request('http://localhost/x', { method: 'POST', headers: { 'content-type': XLSX }, body, duplex: 'half' } as RequestInit);
    await expect(readXlsx(req, MAX)).rejects.toThrow('đứt mạng');
  });
});
