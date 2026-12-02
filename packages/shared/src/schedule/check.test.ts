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
