import { describe, expect, it } from 'vitest';
import { buildSchedulePlan } from './build';
import { checkSchedulePlan } from './check';
import { T12 } from './fixtures';
import { isManager, type SchedulePlan } from './index';

const fresh = (): SchedulePlan => buildSchedulePlan('2026-12', T12, null);
const vy = (p: SchedulePlan) => p.people.find((x) => x.name === 'Nhân Viên 1A')!;

describe('checkSchedulePlan', () => {
  it('lịch vừa tạo không có cảnh báo', () => {
    expect(checkSchedulePlan(fresh())).toEqual([]);
  });

  it('3 Quản lý trực T7', () => {
    const p = fresh();
    const off = p.people.find((x) => isManager(x) && !x.weeks[1]!.sat)!;
    off.weeks[1] = { sat: true, pm: 0 };
    expect(checkSchedulePlan(p)).toContainEqual({
      kind: 'sat-managers',
      week: 1,
      day: 4,
      message: 'T7 12/12: 3 Quản lý trực (yêu cầu 2)',
    });
  });

  it('3 Quản lý nghỉ cùng chiều', () => {
    const p = fresh();
    for (const x of p.people.filter(isManager).slice(0, 3)) x.weeks[1] = { sat: true, pm: 1 };
    expect(checkSchedulePlan(p)).toContainEqual({
      kind: 'pm-managers',
      week: 1,
      day: 1,
      message: 'Chiều T4 09/12: 3 Quản lý nghỉ (tối đa 2)',
    });
  });

  it('lệch 40h', () => {
    const p = fresh();
    const x = vy(p);
    x.weeks[1] = { sat: true, pm: null };
    expect(checkSchedulePlan(p)).toEqual([
      { kind: 'hours', week: 1, userId: x.userId, message: 'Nhân Viên 1A tuần 2: lệch 40h' },
    ]);
    x.weeks[1] = { sat: false, pm: 0 };
    expect(checkSchedulePlan(p)).toEqual([
      { kind: 'hours', week: 1, userId: x.userId, message: 'Nhân Viên 1A tuần 2: lệch 40h' },
    ]);
  });

  it('OFF chiều ngày cao điểm', () => {
    const p = fresh();
    const x = vy(p);
    x.weeks[3] = { sat: true, pm: 3 };
    expect(checkSchedulePlan(p)).toContainEqual({
      kind: 'peak',
      week: 3,
      day: 3,
      userId: x.userId,
      message: 'Nhân Viên 1A OFF chiều T6 25/12 (cao điểm)',
    });
  });

  it('sắp theo tuần rồi theo loại', () => {
    const p = fresh();
    const x = vy(p);
    x.weeks[3] = { sat: true, pm: 3 };
    x.weeks[1] = { sat: false, pm: 0 };
    for (const m of p.people.filter(isManager)) m.weeks[0] = { sat: true, pm: 0 };
    const order = ['sat-managers', 'pm-managers', 'hours', 'peak'];
    const keys = checkSchedulePlan(p).map((w) => w.week * 10 + order.indexOf(w.kind));
    expect(keys).toEqual([...keys].sort((a, b) => a - b));
    const kinds = checkSchedulePlan(p).map((w) => `${w.week}:${w.kind}`);
    expect(kinds[0]).toBe('0:sat-managers');
  });
});

describe('checkSchedulePlan có ngày lễ', () => {
  const person = (
    i: number,
    sat: boolean,
    pm: SchedulePlan['people'][number]['weeks'][number]['pm'],
  ) => ({
    userId: `u${i}`,
    name: `Nhân Viên ${i}A`,
    role: 'staff' as const,
    teamId: null,
    teamName: null,
    weeks: [{ sat, pm }],
  });
  const plan = (friday: string, people: SchedulePlan['people']): SchedulePlan => ({
    month: friday.slice(0, 7) as never,
    weeks: [friday as never],
    people,
  });

  it('T7 trùng lễ có 4 người trực: một cảnh báo holiday, không có hours', () => {
    const p = plan('2027-04-30', [
      person(1, true, 0),
      person(2, true, 1),
      person(3, true, 2),
      person(4, true, null),
      person(5, false, null),
    ]);
    const ws = checkSchedulePlan(p, [{ day: '2027-05-01' as never, name: 'Quốc tế Lao động' }]);
    expect(ws.filter((w) => w.kind === 'holiday')).toEqual([
      {
        kind: 'holiday',
        week: 0,
        day: 4,
        message: 'T7 01/05 trùng lễ Quốc tế Lao động: 4 người được phân trực',
      },
    ]);
    expect(ws.filter((w) => w.kind === 'hours')).toEqual([]);
  });

  it('nháp có pm vào ngày lễ T3 01/09: cảnh báo holiday, không có peak', () => {
    const p = plan('2026-09-04', [{ ...person(1, true, 0), name: 'Nhân Viên 1A' }]);
    const ws = checkSchedulePlan(p, [{ day: '2026-09-01' as never, name: 'Quốc khánh' }]);
    expect(ws.filter((w) => w.kind === 'peak')).toEqual([]);
    expect(ws).toContainEqual({
      kind: 'holiday',
      week: 0,
      day: 0,
      userId: 'u1',
      message: 'Nhân Viên 1A OFF chiều T3 01/09 (ngày lễ)',
    });
  });

  it('lễ thứ Hai vẫn bỏ cảnh báo hours', () => {
    const p = plan('2027-04-30', [person(1, true, null)]);
    expect(checkSchedulePlan(p).map((w) => w.kind)).toContain('hours');
    expect(
      checkSchedulePlan(p, [{ day: '2027-04-26' as never, name: 'Giỗ Tổ' }]).map((w) => w.kind),
    ).not.toContain('hours');
  });

  it('thứ tự: holiday sau peak trong cùng tuần', () => {
    const p = plan('2026-12-25', [person(1, true, 3), person(2, true, 0)]);
    const ws = checkSchedulePlan(p, [{ day: '2026-12-22' as never, name: 'X' }]);
    expect(ws.map((w) => w.kind).slice(-2)).toEqual(['peak', 'holiday']);
  });
});
