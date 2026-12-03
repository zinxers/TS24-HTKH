import { describe, expect, it } from 'vitest';
import type { IsoDate } from './date';
import { holidayDays, holidayGroups, holidayLabel } from './holiday';

const d = (s: string) => s as IsoDate;

describe('holidayLabel', () => {
  it('một ngày', () => {
    expect(
      holidayLabel({ from: d('2027-01-01'), to: d('2027-01-01'), name: 'Tết Dương lịch', days: 1 }),
    ).toBe('01/01/2027 · Tết Dương lịch');
  });
  const tet = { from: d('2027-02-16'), to: d('2027-02-22'), name: 'Tết Nguyên đán', days: 7 };
  it('nhiều ngày', () => {
    expect(holidayLabel(tet)).toBe('16/02/2027 → 22/02/2027 · Tết Nguyên đán (7 ngày)');
  });
  it('rút gọn khi cùng năm', () => {
    expect(holidayLabel(tet, true)).toBe('16/02 → 22/02/2027 · Tết Nguyên đán (7 ngày)');
  });
  it('khác năm không rút gọn', () => {
    expect(
      holidayLabel({ from: d('2026-12-31'), to: d('2027-01-01'), name: 'X', days: 2 }, true),
    ).toBe('31/12/2026 → 01/01/2027 · X (2 ngày)');
  });
});

describe('holidayGroups', () => {
  it('gộp ngày liền nhau cùng tên', () => {
    const g = holidayGroups([
      { day: d('2027-05-01'), name: 'A' },
      { day: d('2027-05-02'), name: 'A' },
      { day: d('2027-05-04'), name: 'A' },
      { day: d('2027-05-05'), name: 'B' },
    ]);
    expect(g).toEqual([
      { from: '2027-05-01', to: '2027-05-02', name: 'A', days: 2 },
      { from: '2027-05-04', to: '2027-05-04', name: 'A', days: 1 },
      { from: '2027-05-05', to: '2027-05-05', name: 'B', days: 1 },
    ]);
  });
  it('rỗng', () => expect(holidayGroups([])).toEqual([]));
});

describe('holidayDays', () => {
  it('tính cả hai đầu', () => {
    expect(holidayDays(d('2027-04-30'), d('2027-05-01'))).toEqual(['2027-04-30', '2027-05-01']);
  });
  it('không có to là một ngày', () => expect(holidayDays(d('2027-04-30'))).toEqual(['2027-04-30']));
});
