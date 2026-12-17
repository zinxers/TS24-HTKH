import { KENH, PHAN_LOAI, type MyKpi, type TeamKpi } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { myKpiSheets, teamKpiSheets, type TeamItem } from './kpi-export';

const item = (ticket: string, amount: number, createdAt: string) => ({
  createdAt,
  ticket,
  kenh: KENH[0],
  phanLoai: PHAN_LOAI[0],
  noiDung: 'nd',
  amount,
});
const zeroK = () => Object.fromEntries(KENH.map((k) => [k, 0])) as TeamKpi['totals']['byKenh'];
const zeroP = () => Object.fromEntries(PHAN_LOAI.map((p) => [p, 0])) as TeamKpi['totals']['byPhanLoai'];

describe('myKpiSheets', () => {
  it('một sheet Dòng đã gửi, giữ thứ tự, giờ VN, đơn giá là số', () => {
    const kpi = { items: [item('T2', 2000, '2026-11-01T17:30:00.000Z'), item('T1', 1000, '2026-11-01T01:00:00.000Z')] } as MyKpi;
    const [s, ...rest] = myKpiSheets(kpi);
    expect(rest).toEqual([]);
    expect(s!.name).toBe('Dòng đã gửi');
    expect(s!.header).toEqual(['Thời điểm', 'Ticket', 'Kênh - Tình trạng', 'Phân loại Ticket', 'Nội dung hỗ trợ', 'Đơn giá (đ)']);
    expect(s!.rows.map((r) => r[1])).toEqual(['T2', 'T1']);
    expect(s!.rows[0]![0]).toBe('02/11/2026 00:30');
    expect(s!.rows[1]![5]).toBe(1000);
  });
});

describe('teamKpiSheets', () => {
  const a = { userId: 'a', fullName: 'An', byKenh: { ...zeroK(), [KENH[0]]: 2 }, byPhanLoai: { ...zeroP(), [PHAN_LOAI[0]]: 2 }, total: 2, money: 3000 };
  const report = {
    rows: [a],
    totals: { byKenh: { ...zeroK(), [KENH[0]]: 2 }, byPhanLoai: { ...zeroP(), [PHAN_LOAI[0]]: 2 }, total: 2, money: 3000, active: 1 },
  } as unknown as TeamKpi;
  const items: TeamItem[] = [{ ...item('T1', 1000, '2026-11-01T01:00:00.000Z'), fullName: 'An' }];

  it('Tổng hợp: đủ cột, dòng Tổng cộng khớp totals', () => {
    const s = teamKpiSheets(report, items)[0]!;
    expect(s.name).toBe('Tổng hợp');
    expect(s.header).toHaveLength(1 + KENH.length + PHAN_LOAI.length + 2);
    expect(s.rows).toHaveLength(2);
    expect(s.rows[0]![0]).toBe('An');
    const last = s.rows.at(-1)!;
    expect(last[0]).toBe('Tổng cộng');
    expect(last.at(-2)).toBe(2);
    expect(last.at(-1)).toBe(3000);
  });
  it('Chi tiết có cột Họ tên', () => {
    const s = teamKpiSheets(report, items)[1]!;
    expect(s.name).toBe('Chi tiết');
    expect(s.header).toEqual(['Thời điểm', 'Họ tên', 'Ticket', 'Kênh - Tình trạng', 'Phân loại Ticket', 'Nội dung hỗ trợ', 'Đơn giá (đ)']);
    expect(s.rows[0]!.slice(1, 3)).toEqual(['An', 'T1']);
  });
});
