import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../date';
import { buildSchedulePlan } from './build';
import { T12 } from './fixtures';
import { myWeekFriday, myWeekLine } from './my-week';
import type { SchedulePlan } from './plan';

const d = (s: string) => s as IsoDate;
const dec = buildSchedulePlan('2026-12', T12, null);
const w = dec.weeks.indexOf(d('2026-12-11'));

describe('myWeekLine', () => {
  it('OFF chiều và trực T7', () => {
    const p = structuredClone(dec);
    const x = p.people[5]!;
    x.weeks[w] = { sat: true, pm: 1 };
    expect(myWeekLine(p, x.userId, d('2026-12-09'), [])).toBe(
      'nghỉ chiều T4 09/12, làm sáng T7 12/12 (08:00 – 12:00)',
    );
  });
  it('nghỉ T7', () => {
    const p = structuredClone(dec);
    const x = p.people[5]!;
    x.weeks[w] = { sat: false, pm: null };
    expect(myWeekLine(p, x.userId, d('2026-12-12'), [])).toBe('làm cả tuần, nghỉ T7 12/12');
  });
  it('T6 lễ và T7 trùng lễ', () => {
    const p: SchedulePlan = {
      month: '2027-04' as never,
      weeks: [d('2027-04-30')],
      people: [
        {
          userId: 'u',
          name: 'Nhân Viên 1A',
          role: 'staff',
          teamId: null,
          teamName: null,
          weeks: [{ sat: true, pm: 0 }],
        },
      ],
    };
    const hol = [
      { day: d('2027-04-30'), name: 'Giải phóng miền Nam' },
      { day: d('2027-05-01'), name: 'Quốc tế Lao động' },
    ];
    expect(myWeekLine(p, 'u', d('2027-04-26'), hol)).toBe(
      'nghỉ chiều T3 27/04, nghỉ lễ T6 30/04, làm sáng T7 01/05 (08:00 – 12:00, trùng lễ Quốc tế Lao động)',
    );
  });
  it('OFF chiều rơi vào ngày lễ thì bỏ vế OFF chiều', () => {
    const p: SchedulePlan = {
      month: '2027-04' as never,
      weeks: [d('2027-04-30')],
      people: [
        {
          userId: 'u',
          name: 'Nhân Viên 1A',
          role: 'staff',
          teamId: null,
          teamName: null,
          weeks: [{ sat: false, pm: 3 }],
        },
      ],
    };
    expect(myWeekLine(p, 'u', d('2027-04-26'), [{ day: d('2027-04-30'), name: 'X' }])).toBe(
      'nghỉ lễ T6 30/04, nghỉ T7 01/05',
    );
  });
  it('không có người hoặc không có lịch', () => {
    expect(myWeekLine(dec, 'không-có', d('2026-12-09'), [])).toBeNull();
    expect(myWeekLine(null, dec.people[0]!.userId, d('2026-12-09'), [])).toBeNull();
    expect(myWeekLine(dec, dec.people[0]!.userId, d('2027-01-05'), [])).toBeNull();
  });
});

describe('myWeekFriday', () => {
  it('Chủ nhật lấy tuần sau', () => expect(myWeekFriday(d('2027-01-31'))).toBe('2027-02-05'));
  it('thứ Hai', () => expect(myWeekFriday(d('2027-01-25'))).toBe('2027-01-29'));
  it('thứ Bảy', () => expect(myWeekFriday(d('2027-01-30'))).toBe('2027-01-29'));
});
