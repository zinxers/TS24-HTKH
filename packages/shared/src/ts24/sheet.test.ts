import { describe, expect, it } from 'vitest';
import { ts24EmailSheetRows, ts24SheetRows, type Ts24EmailSheetRow } from './sheet';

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

  it('quá 300 dòng: lỗi cả file', () => {
    const m = [H, ...Array.from({ length: 301 }, (_, i) => [String(i), 'C', 'a'])];
    expect(ts24SheetRows(m)).toEqual({ rows: [], error: 'Tối đa 300 dòng mỗi file' });
  });

  it('300 dòng: đọc được', () => {
    const m = [H, ...Array.from({ length: 300 }, (_, i) => [String(i), 'C', 'a'])];
    const r = ts24SheetRows(m);
    expect(r.rows).toHaveLength(300);
    expect(r.error).toBe('');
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

describe('ts24EmailSheetRows', () => {
  const EH = ['MST', 'Email', 'Tiêu đề', 'Nội dung email thông báo'];
  const err = (row: string[]) => {
    const r = ts24EmailSheetRows([EH, row]);
    return Array.isArray(r) ? r[0]!.error : r.error;
  };

  it.each([
    [['1', '', 'T', 'B'], 'Thiếu Email'],
    [['1', 'a@b', 'T', 'B'], 'Email không đúng định dạng'],
    [['1', 'a'.repeat(250) + '@b.vn', 'T', 'B'], 'Email không đúng định dạng'],
    [['1', 'a@b.vn', '', 'B'], 'Thiếu Tiêu đề'],
    [['1', 'a@b.vn', 'a'.repeat(201), 'B'], 'Tiêu đề tối đa 200 ký tự'],
    [['1', 'a@b.vn', 'T', ''], 'Thiếu Nội dung email thông báo'],
    [['1', 'a@b.vn', 'T', 'a'.repeat(10001)], 'Nội dung email tối đa 10000 ký tự'],
    [['', 'a@b.vn', 'T', 'B'], 'Thiếu MST'],
    [['a'.repeat(51), 'a@b.vn', 'T', 'B'], 'MST quá dài (tối đa 50 ký tự)'],
    [['1', 'a@b.vn', 'T', 'B'], ''],
  ])('lỗi %j', (row, msg) => {
    expect(err(row)).toBe(msg);
  });

  it('trim email, tiêu đề; nội dung giữ xuống dòng giữa', () => {
    const r = ts24EmailSheetRows([EH, [' 1 ', ' a@b.vn ', ' T ', '\n x\ny \n']]) as Ts24EmailSheetRow[];
    expect(r[0]).toMatchObject({ line: 2, mst: '1', email: 'a@b.vn', title: 'T', body: 'x\ny', error: '' });
  });

  it('trùng MST + email (không phân biệt hoa thường) + tiêu đề; dòng lỗi không làm mốc', () => {
    const r = ts24EmailSheetRows([
      EH,
      ['1', 'bad', 'T', 'B'],
      ['1', 'A@B.vn', 'T', 'B'],
      ['1', 'a@b.vn', 'T', 'B'],
      ['1', 'bad', 'T', 'B'],
    ]) as { dup?: number }[];
    expect(r[1]!.dup).toBeUndefined();
    expect(r[2]!.dup).toBe(3);
    expect(r[3]!.dup).toBeUndefined();
  });

  it('bỏ dòng trống; quá 300 dòng: lỗi cả file', () => {
    expect((ts24EmailSheetRows([EH, ['', '', '', ''], ['1', 'a@b.vn', 'T', 'B']]) as unknown[]).length).toBe(1);
    const m = [EH, ...Array.from({ length: 301 }, (_, i) => [String(i), 'a@b.vn', 'T', 'B'])];
    expect(ts24EmailSheetRows(m)).toEqual({ error: 'Tối đa 300 dòng mỗi file' });
  });
});
