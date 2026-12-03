import { describe, expect, it } from 'vitest';
import { holidayAddSchema, holidayRangeSchema } from './holiday';

const msg = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.error?.issues[0]?.message;

describe('holidayAddSchema', () => {
  it('hợp lệ, tên được chuẩn hóa', () => {
    const r = holidayAddSchema.parse({
      from: '2027-02-16',
      to: '2027-02-22',
      name: '  Tết   Nguyên đán ',
    });
    expect(r).toEqual({ from: '2027-02-16', to: '2027-02-22', name: 'Tết Nguyên đán' });
  });
  it('không có to', () => {
    expect(
      holidayAddSchema.parse({ from: '2027-01-01', name: 'Tết Dương lịch' }).to,
    ).toBeUndefined();
  });
  it('to trước from', () => {
    expect(
      msg(holidayAddSchema.safeParse({ from: '2027-01-02', to: '2027-01-01', name: 'A' })),
    ).toBe('Đến ngày phải sau hoặc bằng Từ ngày');
  });
  it('đợt 32 ngày', () => {
    expect(
      msg(holidayAddSchema.safeParse({ from: '2027-01-01', to: '2027-02-01', name: 'A' })),
    ).toBe('Mỗi đợt nghỉ tối đa 31 ngày');
  });
  it('đợt 31 ngày được', () => {
    expect(
      holidayAddSchema.safeParse({ from: '2027-01-01', to: '2027-01-31', name: 'A' }).success,
    ).toBe(true);
  });
  it('năm 1999', () => {
    expect(msg(holidayAddSchema.safeParse({ from: '1999-01-01', name: 'A' }))).toBe(
      'Ngày nghỉ không hợp lệ',
    );
  });
  it('ngày sai', () => {
    expect(msg(holidayAddSchema.safeParse({ from: '2027-02-30', name: 'A' }))).toBe(
      'Ngày nghỉ không hợp lệ',
    );
  });
  it('tên trống', () => {
    expect(msg(holidayAddSchema.safeParse({ from: '2027-01-01', name: '   ' }))).toBe(
      'Vui lòng nhập tên ngày nghỉ',
    );
  });
  it('tên 101 ký tự', () => {
    expect(holidayAddSchema.safeParse({ from: '2027-01-01', name: 'a'.repeat(101) }).success).toBe(
      false,
    );
    expect(holidayAddSchema.safeParse({ from: '2027-01-01', name: 'a'.repeat(100) }).success).toBe(
      true,
    );
  });
});

describe('holidayRangeSchema', () => {
  it('hợp lệ', () => {
    expect(holidayRangeSchema.safeParse({ from: '2027-01-01', to: '2027-12-31' }).success).toBe(
      true,
    );
  });
  it('to trước from', () => {
    expect(msg(holidayRangeSchema.safeParse({ from: '2027-01-02', to: '2027-01-01' }))).toBe(
      'Đến ngày phải sau hoặc bằng Từ ngày',
    );
  });
  it('quá 400 ngày', () => {
    expect(holidayRangeSchema.safeParse({ from: '2027-01-01', to: '2028-02-05' }).success).toBe(
      false,
    );
  });
});
