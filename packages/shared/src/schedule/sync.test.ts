import { describe, expect, it } from 'vitest';
import { buildSchedulePlan } from './build';
import { FIXTURE_TEAMS, T12, fixtureUid } from './fixtures';
import { syncSchedulePeople } from './sync';

const dec = buildSchedulePlan('2026-12', T12, null);
const cells = (p: typeof dec) => new Map(p.people.map((x) => [x.userId, x.weeks]));
const team2 = FIXTURE_TEAMS[1];
const newcomer = {
  userId: fixtureUid(50),
  name: 'Âu Văn Mới',
  role: 'staff' as const,
  teamId: team2.id,
  teamName: team2.name,
  teamOrder: team2.order,
};

describe('syncSchedulePeople', () => {
  it('bỏ người không còn hoạt động', () => {
    const gone = T12[3]!;
    const out = syncSchedulePeople(
      dec,
      T12.filter((m) => m !== gone),
    );
    expect(out.people.map((x) => x.userId)).not.toContain(gone.userId);
    expect(out.people).toHaveLength(20);
  });

  it('thêm người mới cuối team 2, không đụng ô người khác', () => {
    const out = syncSchedulePeople(dec, [...T12, newcomer]);
    const i = out.people.findIndex((x) => x.userId === newcomer.userId);
    expect(out.people[i - 1]!.teamId).toBe(team2.id);
    expect(out.people[i + 1]!.teamId).not.toBe(team2.id);
    for (const w of out.people[i]!.weeks) expect(w.sat).toBe(w.pm !== null);
    const before = cells(dec);
    for (const x of out.people)
      if (x.userId !== newcomer.userId) expect(x.weeks).toEqual(before.get(x.userId));
  });

  it('đổi tên chỉ đổi name, giữ ô', () => {
    const renamed = T12.map((m, i) => (i === 3 ? { ...m, name: 'Nhân Viên 1A (mới)' } : m));
    const out = syncSchedulePeople(dec, renamed);
    const x = out.people.find((p) => p.userId === T12[3]!.userId)!;
    expect(x.name).toBe('Nhân Viên 1A (mới)');
    expect(x.weeks).toEqual(cells(dec).get(x.userId));
  });

  it('không sửa plan đầu vào', () => {
    const copy = structuredClone(dec);
    syncSchedulePeople(dec, [...T12.slice(1), newcomer]);
    expect(dec).toEqual(copy);
  });
});

describe('tạo tháng sau khi nhân sự thay đổi', () => {
  it('người bị khóa bị bỏ, người mới được xếp, không lỗi', () => {
    const members = [...T12.filter((_, i) => i !== 5), newcomer];
    const jan = buildSchedulePlan('2027-01', members, dec);
    expect(jan.people.map((x) => x.userId)).not.toContain(T12[5]!.userId);
    const n = jan.people.find((x) => x.userId === newcomer.userId)!;
    expect(n.weeks).toHaveLength(5);
    for (const w of n.weeks) expect(w.sat).toBe(w.pm !== null);
  });
});
