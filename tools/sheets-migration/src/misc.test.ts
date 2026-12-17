import { describe, expect, it } from 'vitest';
import { HEADERS } from './model';
import { mapHolidays, mapRates } from './misc';

describe('mapRates', () => {
  it('không có tab thì 11 dòng mặc định', () => {
    const { rates, rejects } = mapRates(undefined);
    expect(rates).toHaveLength(11);
    expect(rates.every((r) => r.effectiveFrom === '2000-01-01' && r.byEmail === null)).toBe(true);
    expect(rates.find((r) => r.kenh === 'Chăm sóc KH')?.amount).toBe(5000);
    expect(rejects).toEqual([]);
  });
  it('dòng Sheet thêm 11 dòng; ngày trùng và số lạ bị reject', () => {
    const line = (d: string, v = '700') => [d, ...HEADERS.RATES.slice(1, 12).map(() => v), 'A@Example.com ', '01/09/2026 8:00:00'];
    const { rates, rejects } = mapRates([[...HEADERS.RATES], line('2026-09-16'), line('2026-09-16'), line('2026-10-16', 'x')]);
    expect(rates).toHaveLength(22);
    expect(rates.at(-1)).toMatchObject({ effectiveFrom: '2026-09-16', amount: 700, byEmail: 'a@example.com' });
    expect(rejects.map((r) => r.row)).toEqual([3, 4]);
  });
  it('dòng Sheet ngày 2000-01-01 thay đơn giá mặc định của kênh', () => {
    const line = (d: string) => [d, ...HEADERS.RATES.slice(1, 12).map(() => '700'), '', '01/09/2026 8:00:00'];
    const { rates, rejects } = mapRates([[...HEADERS.RATES], line('2000-01-01'), line('2000-01-01')]);
    expect(rejects.map((r) => r.row)).toEqual([3]);
    expect(rates).toHaveLength(11);
    expect(rates.every((r) => r.amount === 700 && r.row === 2)).toBe(true);
  });
});

describe('mapHolidays', () => {
  const head = [...HEADERS.HOLIDAYS];
  it('đọc ngày nghỉ, trùng ngày thì reject', () => {
    const r = ['2026-09-02', 'Quốc khánh', 'a@example.com', '01/09/2026 8:00:00'];
    const { holidays, rejects } = mapHolidays([head, r, r]);
    expect(holidays).toEqual([{ row: 2, day: '2026-09-02', name: 'Quốc khánh', byEmail: 'a@example.com', createdAt: '2026-09-01T01:00:00.000Z' }]);
    expect(rejects).toHaveLength(1);
    expect(rejects[0]?.row).toBe(3);
  });
  it('Người thêm trống thì reject đúng lý do', () => {
    const { holidays, rejects } = mapHolidays([head, ['2026-09-02', 'Quốc khánh', '', '01/09/2026 8:00:00']]);
    expect(holidays).toEqual([]);
    expect(rejects).toEqual([{ tab: 'NGAY_NGHI', row: 2, reason: 'Người thêm trống' }]);
  });
});
