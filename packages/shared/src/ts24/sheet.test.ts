import { describe, expect, it } from 'vitest';
import { ts24SheetRows } from './sheet';

const H = ['MST', 'Kênh', 'Nội dung'];

describe('ts24SheetRows', () => {
  it('bỏ dòng trống, line là số dòng Excel, chuẩn hóa, báo trùng', () => {
    const r = ts24SheetRows([
      H,
      [' 0302030265 ', 'pi', 'a'],
      ['', '', ''],
      ['', 'C', 'b'],
      ['x', 'PI', 'c'],
      [' 0302030265 ', 'PI', 'a'],
    ]);
    expect(r.error).toBe('');
    expect(r.rows.map((x) => x.line)).toEqual([2, 4, 5, 6]);
    expect(r.rows[0]).toMatchObject({ mst: '0302030265', kenhCode: 'PI', error: '' });
    expect(r.rows[1]!.error).toBe('Thiếu MST');
    expect(r.rows[3]!.dup).toBe(2);
  });

  it.each([
    [['a'.repeat(51), 'C', 'x'], 'MST quá dài (tối đa 50 ký tự)'],
    [['1', 'X', 'x'], 'Kênh tiếp nhận phải là C hoặc PI'],
    [['1', 'C', ''], 'Thiếu Nội dung hỗ trợ'],
    [['1', 'C', 'a'.repeat(1001)], 'Nội dung hỗ trợ tối đa 1000 ký tự'],
  ])('lỗi %j', (row, msg) => {
    expect(ts24SheetRows([H, row]).rows[0]!.error).toBe(msg);
  });

  it('quá 200 dòng: lỗi cả file', () => {
    const m = [H, ...Array.from({ length: 201 }, (_, i) => [String(i), 'C', 'a'])];
    expect(ts24SheetRows(m)).toEqual({ rows: [], error: 'Tối đa 200 dòng mỗi file' });
  });

  it('dòng ✗ không bao giờ là dòng mà dòng trùng phía sau trỏ tới', () => {
    const r = ts24SheetRows([['h'], ['1', 'X', 'a'], ['1', 'X', 'a'], ['2', 'C', 'b'], ['2', 'C', 'b']]);
    expect(r.rows[0]!.error).not.toBe('');
    expect(r.rows[1]!.error).not.toBe('');
    expect(r.rows[0]!.dup).toBeUndefined();
    expect(r.rows[1]!.dup).toBeUndefined();
    expect(r.rows[3]!.dup).toBe(4);
  });
});
