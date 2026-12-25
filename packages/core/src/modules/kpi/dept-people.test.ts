import { PHAN_LOAI, type PhanLoaiCounts, type Team, type TeamKpiRow } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { deptPeople } from './dept-people';

const A: Team = { id: 'a', name: 'Team A', shortName: 'TA' };
const B: Team = { id: 'b', name: 'Team B', shortName: 'TB' };
const [HO_TRO, CAU_HINH] = PHAN_LOAI;

type Input = Parameters<typeof deptPeople>[0];
const counts = (...n: number[]) => Object.fromEntries(PHAN_LOAI.map((p, i) => [p, n[i] ?? 0])) as PhanLoaiCounts;
const row = (userId: string, fullName: string, ...n: number[]) =>
  ({ userId, fullName, avatarKey: null, active: false, byPhanLoai: counts(...n), total: n.reduce((a, b) => a + b, 0) }) as TeamKpiRow;
const user = (id: string, full_name: string, team_id: string | null, over: Partial<Input['users'][number]> = {}): Input['users'][number] => ({
  id,
  full_name,
  team_id,
  status: 'active',
  avatar_key: null,
  ...over,
});
const run = (o: { a?: TeamKpiRow[]; b?: TeamKpiRow[] } & Partial<Omit<Input, 'tables'>>) =>
  deptPeople({
    tables: [{ team: A, rows: o.a ?? [] }, { team: B, rows: o.b ?? [] }],
    noTeamCells: o.noTeamCells ?? [],
    noTeamNames: o.noTeamNames ?? [],
    users: o.users ?? [],
  });

describe('deptPeople', () => {
  it('chuyển team: một hàng, cộng ticket, team hiện tại', () => {
    expect(run({ a: [row('u1', 'Bảo', 2)], b: [row('u1', 'Bảo Mới', 0, 1)], users: [user('u1', 'Bảo Mới', 'b')] })).toEqual([
      { userId: 'u1', fullName: 'Bảo Mới', avatarKey: null, active: true, team: B, byPhanLoai: counts(2, 1), total: 3 },
    ]);
  });

  it('có cả dòng team và dòng không thuộc team: một hàng, cộng đủ', () => {
    const people = run({
      a: [row('u1', 'An', 2)],
      noTeamCells: [{ userId: 'u1', phanLoai: CAU_HINH, count: 1 }],
      noTeamNames: [{ userId: 'u1', fullName: 'An' }],
      users: [user('u1', 'An', 'a')],
    });
    expect(people).toHaveLength(1);
    expect(people[0]).toMatchObject({ total: 3, team: A, byPhanLoai: counts(2, 1) });
  });

  it('Trưởng phòng: không thuộc team, đang hoạt động, có ảnh; nhiều ô cùng phân loại được cộng', () => {
    const cell = { userId: 'h', phanLoai: HO_TRO, count: 2 };
    expect(run({ noTeamCells: [cell, cell], users: [user('h', 'Trưởng', null, { avatar_key: 'k' })] })).toEqual([
      { userId: 'h', fullName: 'Trưởng', avatarKey: 'k', active: true, team: null, byPhanLoai: counts(4), total: 4 },
    ]);
  });

  it('chưa có ticket: vẫn có mặt với số 0', () => {
    expect(run({ a: [row('u1', 'An')], users: [user('u1', 'An', 'a')] })).toMatchObject([{ userId: 'u1', team: A, total: 0 }]);
  });

  it('bị khóa: không hoạt động, vẫn giữ team', () => {
    expect(run({ a: [row('u1', 'An', 1)], users: [user('u1', 'An', 'a', { status: 'locked' })] })).toMatchObject([
      { active: false, team: A },
    ]);
  });

  it('đã xóa, có ticket ở A và B: team đầu tiên và tên chụp ở team đó', () => {
    expect(run({ a: [row('u1', 'Bảo', 1)], b: [row('u1', 'Bảo Mới', 1)] })).toMatchObject([
      { active: false, team: A, fullName: 'Bảo', avatarKey: null, total: 2 },
    ]);
  });

  it('đã xóa, chỉ có dòng không thuộc team: tên chụp trên dòng', () => {
    expect(
      run({ noTeamCells: [{ userId: 'u1', phanLoai: HO_TRO, count: 1 }], noTeamNames: [{ userId: 'u1', fullName: 'Cũ' }] }),
    ).toMatchObject([{ fullName: 'Cũ', team: null, active: false, total: 1 }]);
  });

  it('trùng họ tên: hai hàng, xếp theo userId', () => {
    const people = run({ a: [row('u2', 'An', 1), row('u1', 'An', 2)], users: [user('u2', 'An', 'a'), user('u1', 'An', 'a')] });
    expect(people.map((p) => [p.userId, p.total])).toEqual([['u1', 2], ['u2', 1]]);
  });

  it('sắp xếp theo bảng chữ cái tiếng Việt', () => {
    const people = run({ a: [row('1', 'Đạt', 1), row('2', 'Bảo', 1)], b: [row('3', 'Ánh', 1)] });
    expect(people.map((p) => p.fullName)).toEqual(['Ánh', 'Bảo', 'Đạt']);
  });
});
