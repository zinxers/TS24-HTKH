import { describe, expect, it } from 'vitest';
import { checkHeader, dataRows, normEmail, parseSheetDate, parseVnTimestamp, unquote } from './cells';
import { HEADERS } from './model';

describe('parseVnTimestamp', () => {
  it('đổi giờ VN sang ISO UTC', () => {
    expect(parseVnTimestamp('15/12/2026 23:59:59')).toBe('2026-12-15T16:59:59.000Z');
    expect(parseVnTimestamp('16/12/2026 0:00:01')).toBe('2026-12-15T17:00:01.000Z');
    expect(parseVnTimestamp('1/2/2026 9:05:00')).toBe('2026-02-01T02:05:00.000Z');
  });
  it('ngày giờ sai trả null', () => {
    expect(parseVnTimestamp('31/02/2026 1:00:00')).toBeNull();
    expect(parseVnTimestamp('abc')).toBeNull();
  });
});

describe('parseSheetDate', () => {
  it('nhận ISO, d/M/yyyy, serial Excel', () => {
    expect(parseSheetDate('2026-09-02')).toBe('2026-09-02');
    expect(parseSheetDate('2/9/2026')).toBe('2026-09-02');
    expect(parseSheetDate('46267')).toBe('2026-09-02');
    expect(parseSheetDate('x')).toBeNull();
  });
  it('serial vô lý trả null, không ném lỗi', () => {
    expect(parseSheetDate('99999999999999')).toBeNull();
    expect(parseSheetDate('20260902')).toBeNull();
  });
});

describe('unquote', () => {
  it('chỉ bỏ dấu nháy đầu trước = + - @', () => {
    expect(unquote("'=SUM(1)")).toBe('=SUM(1)');
    expect(unquote("'abc")).toBe("'abc");
  });
});

it('normEmail', () => expect(normEmail(' A@Example.COM ')).toBe('a@example.com'));

describe('checkHeader', () => {
  it('sai tiêu đề thì ném lỗi', () => {
    expect(() => checkHeader('KPI', ['Timestamp', 'sai'], HEADERS.KPI)).toThrow('Tab KPI');
  });
  it('đúng thì qua', () => {
    expect(() => checkHeader('KPI', [...HEADERS.KPI], HEADERS.KPI)).not.toThrow();
  });
});

it('dataRows bỏ tiêu đề và dòng trống', () => {
  expect(dataRows([['h'], ['a'], ['', ''], ['b']])).toEqual([
    { row: 2, cells: ['a'] },
    { row: 4, cells: ['b'] },
  ]);
});

describe('checkHeader (đạt)', () => {
  it('đúng mẫu thì không ném, bỏ khoảng trắng hai đầu', () => {
    expect(() => checkHeader('USER', HEADERS.USER.map((h) => ` ${h} `), HEADERS.USER)).not.toThrow();
  });
});
