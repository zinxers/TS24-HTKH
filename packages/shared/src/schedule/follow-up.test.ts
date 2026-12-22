import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../date';
import { reportFollowUp, scheduleSatOff, workdaysBetween, type FollowUpRow } from './follow-up';
import type { SchedulePlan } from './plan';

const d = (s: string) => s as IsoDate;
const row = (userId: string, name: string, days: string[], since = '2000-01-01'): FollowUpRow => ({
  userId,
  name,
  days: days as IsoDate[],
  since: d(since),
});

describe('workdaysBetween', () => {
  it('bỏ Chủ nhật, tính cả hai đầu', () => {
    const w = workdaysBetween(d('2026-10-26'), d('2026-11-01'), []);
    expect(w).toEqual([
      '2026-10-26',
      '2026-10-27',
      '2026-10-28',
      '2026-10-29',
      '2026-10-30',
      '2026-10-31',
    ]);
  });
  it('bỏ ngày lễ', () => {
    expect(workdaysBetween(d('2026-11-16'), d('2026-11-22'), [])).toHaveLength(6);
    expect(
      workdaysBetween(d('2026-11-16'), d('2026-11-22'), [d('2026-11-18'), d('2026-11-22')]),
    ).toHaveLength(5);
  });
  it('to trước from thì rỗng', () =>
    expect(workdaysBetween(d('2026-11-02'), d('2026-11-01'), [])).toEqual([]));
});

describe('reportFollowUp', () => {
  it('đếm ngày thiếu tới hôm nay', () => {
    const rows = [row('a', 'A', ['2026-10-26'])];
    const f = reportFollowUp(rows, d('2026-10-26'), d('2026-11-01'), d('2026-10-28'), [], {});
    expect(f.workdays).toBe(3);
    expect(f.last8Days).toEqual(['2026-10-26', '2026-10-27', '2026-10-28']);
    expect(f.people).toEqual([
      { userId: 'a', name: 'A', reported: 1, workdays: 3, missing: 2, last8: [true, false, false] },
    ]);
    expect(f.todayMissing).toEqual([{ userId: 'a', name: 'A' }]);
  });
  it('hôm nay Chủ nhật: todayMissing null', () => {
    const f = reportFollowUp(
      [row('a', 'A', [])],
      d('2026-10-26'),
      d('2026-11-01'),
      d('2026-11-01'),
      [],
      {},
    );
    expect(f.todayMissing).toBeNull();
  });
  it('kỳ chưa tới', () => {
    const f = reportFollowUp(
      [row('a', 'A', [])],
      d('2026-11-02'),
      d('2026-11-08'),
      d('2026-10-28'),
      [],
      {},
    );
    expect(f.workdays).toBe(0);
    expect(f.people[0]!.missing).toBe(0);
    expect(f.todayMissing).toBeNull();
  });
  it('ngày nghỉ theo lịch không tính thiếu, trừ khi có gửi', () => {
    const wk = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'];
    const rows = [row('a', 'A', wk), row('b', 'B', wk), row('c', 'C', [...wk, '2026-11-07'])];
    const off = { a: [d('2026-11-07')], c: [d('2026-11-07')] };
    const f = reportFollowUp(rows, d('2026-11-02'), d('2026-11-08'), d('2026-11-07'), [], off);
    const p = (id: string) => f.people.find((x) => x.userId === id)!;
    expect(f.workdays).toBe(6);
    expect([p('a').reported, p('a').workdays, p('a').missing]).toEqual([5, 5, 0]);
    expect([p('b').reported, p('b').workdays, p('b').missing]).toEqual([5, 6, 1]);
    expect([p('c').reported, p('c').workdays, p('c').missing]).toEqual([6, 6, 0]);
    expect([p('a').last8[5], p('b').last8[5], p('c').last8[5]]).toEqual([null, false, true]);
    expect(f.todayMissing).toEqual([{ userId: 'b', name: 'B' }]);
    expect(f.people.map((x) => x.userId)).toEqual(['b', 'a', 'c']);
    const allOff = reportFollowUp(
      rows.slice(0, 1),
      d('2026-11-02'),
      d('2026-11-08'),
      d('2026-11-07'),
      [],
      off,
    );
    expect(allOff.todayMissing).toBeNull();
  });
  it('ngày lễ không là ngày làm việc; hôm nay lễ thì todayMissing null', () => {
    const rows = [row('a', 'A', ['2026-11-16'])];
    const plain = reportFollowUp(rows, d('2026-11-16'), d('2026-11-18'), d('2026-11-18'), [], {});
    expect([plain.workdays, plain.people[0]!.missing, plain.todayMissing?.length]).toEqual([
      3, 2, 1,
    ]);
    const hol = reportFollowUp(
      rows,
      d('2026-11-16'),
      d('2026-11-18'),
      d('2026-11-18'),
      [d('2026-11-18')],
      {},
    );
    expect([hol.workdays, hol.people[0]!.missing, hol.people[0]!.last8.length]).toEqual([2, 1, 2]);
    expect(hol.todayMissing).toBeNull();
  });
  it('since: ngày trước khi tạo tài khoản không tính', () => {
    const rows = [row('n', 'Mới', ['2026-11-04', '2026-11-05', '2026-11-06'], '2026-11-04')];
    const f = reportFollowUp(rows, d('2026-11-02'), d('2026-11-08'), d('2026-11-06'), [], {});
    expect(f.workdays).toBe(5);
    expect(f.people[0]).toMatchObject({ workdays: 3, reported: 3, missing: 0 });
    expect(f.people[0]!.last8).toEqual([null, null, true, true, true]);
    expect(f.todayMissing).toEqual([]);
  });
  it('since sau hôm nay: không tính hôm nay', () => {
    const f = reportFollowUp(
      [row('n', 'Mới', [], '2026-11-07')],
      d('2026-11-02'),
      d('2026-11-08'),
      d('2026-11-06'),
      [],
      {},
    );
    expect(f.todayMissing).toBeNull();
    expect(f.people[0]!.missing).toBe(0);
  });
});

it('last8Days: 8 ngày làm việc cuối, bỏ Chủ nhật và ngày lễ, cùng độ dài với last8', () => {
  const f = reportFollowUp([row('a', 'A', [])], d('2026-11-16'), d('2026-12-15'), d('2026-11-28'), [d('2026-11-25')], {});
  expect(f.last8Days).toEqual([
    '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-23', '2026-11-24', '2026-11-26', '2026-11-27', '2026-11-28',
  ]);
  expect(f.people[0]!.last8).toHaveLength(8);
});

describe('scheduleSatOff', () => {
  it('T7 có sat = false theo từng người', () => {
    const plan = {
      month: '2026-11',
      weeks: ['2026-11-06', '2026-11-13'],
      people: [
        {
          userId: 'a',
          weeks: [
            { sat: true, pm: 0 },
            { sat: false, pm: null },
          ],
        },
        {
          userId: 'b',
          weeks: [
            { sat: false, pm: null },
            { sat: true, pm: 1 },
          ],
        },
      ],
    } as unknown as SchedulePlan;
    expect(scheduleSatOff([plan])).toEqual({ a: ['2026-11-14'], b: ['2026-11-07'] });
  });
});
