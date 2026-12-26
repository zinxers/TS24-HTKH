import { describe, expect, it } from 'vitest';
import { buildRoster } from './evaluation-roster';
import { EMPTY, FULL, scoreRow, T1, T2, TEAMS, uid, user } from './evaluation.service.fakes';

const users = () => [
  user(1, 'Trưởng Phòng', 'head', null),
  user(6, 'Chi', 'staff', T1),
  user(4, 'Ánh', 'staff', T1),
  user(2, 'Quản Lý Một', 'manager', T1),
  user(5, 'Bình', 'staff', T2),
  user(8, 'Khóa', 'staff', T2, 'locked'),
];
type Input = Parameters<typeof buildRoster>[0];
const roster = (patch: Partial<Input> = {}) =>
  buildRoster({ users: users(), teams: TEAMS, rows: [], closedTeamIds: [], previousWork: new Map(), ...patch });
const names = (r: ReturnType<typeof roster>) => r.teams.map((t) => t.rows.map((p) => p.fullName));

describe('buildRoster', () => {
  it('team chưa gửi: người đang hoạt động, Quản lý trước rồi theo họ tên', () => {
    const r = roster();
    expect(names(r)).toEqual([['Quản Lý Một', 'Ánh', 'Chi'], ['Bình']]);
    expect(r.teams[0]!.rows[1]).toEqual({
      userId: uid(4),
      employeeCode: '04',
      fullName: 'Ánh',
      role: 'staff',
      scores: EMPTY,
      surplus: false,
      excluded: false,
      work: '',
      version: null,
    });
    expect(r.candidates).toEqual([]);
  });

  it('người khóa đã có dòng thì còn trong bảng', () => {
    expect(names(roster({ rows: [scoreRow(8, 'Khóa', 'staff', T2)] }))[1]).toEqual(['Bình', 'Khóa']);
  });

  it('người đổi team sau khi có dòng chỉ xuất hiện ở team ghi trên dòng', () => {
    const r = roster({
      users: users().map((u) => (u.id === uid(4) ? user(4, 'Ánh', 'staff', T2) : u)),
      rows: [scoreRow(4, 'Ánh', 'staff', T1)],
    });
    expect(names(r)).toEqual([['Quản Lý Một', 'Ánh', 'Chi'], ['Bình']]);
  });

  it('team đã chốt không tự thêm người; người đó là candidate, trừ người bị khóa', () => {
    const r = roster({ rows: [scoreRow(2, 'Quản Lý Một', 'manager', T1)], closedTeamIds: [T1, T2] });
    expect(names(r)).toEqual([['Quản Lý Một'], []]);
    expect(r.candidates).toEqual([
      { userId: uid(4), fullName: 'Ánh', teamId: T1, teamName: 'Team 1' },
      { userId: uid(5), fullName: 'Bình', teamId: T2, teamName: 'Team 2' },
      { userId: uid(6), fullName: 'Chi', teamId: T1, teamName: 'Team 1' },
    ]);
  });

  it('người chưa có dòng nhận phần công việc gần nhất; đã có dòng thì giữ chữ của dòng', () => {
    const r = roster({
      rows: [scoreRow(5, 'Bình', 'staff', T2)],
      previousWork: new Map([[uid(1), 'Điều hành'], [uid(4), 'Trực chat'], [uid(5), 'Cũ']]),
    });
    expect(r.head).toMatchObject({ userId: uid(1), work: 'Điều hành', version: null, scores: EMPTY });
    expect(r.teams[0]!.rows[1]!.work).toBe('Trực chat');
    expect(r.teams[1]!.rows[0]!.work).toBe('');
  });

  it('bàn giao: Trưởng phòng mới có dòng team thì dòng đó thành dòng Trưởng phòng, bỏ điểm', () => {
    const r = roster({
      users: [user(2, 'Quản Lý Một', 'head', null), user(1, 'Trưởng Phòng', 'manager', T1), user(4, 'Ánh', 'staff', T1)],
      rows: [scoreRow(2, 'Quản Lý Một', 'head', T1, { work: 'Việc', surplus: true, version: 3 })],
    });
    expect(r.convertHead).toBe(true);
    expect(r.head).toMatchObject({ userId: uid(2), scores: EMPTY, surplus: false, work: 'Việc', version: 3 });
    expect(names(r)[0]).toEqual(['Trưởng Phòng', 'Ánh']);
  });

  it('dòng Trưởng phòng đã có thì giữ người cũ, không vào team', () => {
    const r = roster({
      users: [user(2, 'Quản Lý Một', 'head', null), user(1, 'Trưởng Phòng', 'manager', T1), user(4, 'Ánh', 'staff', T1)],
      rows: [scoreRow(1, 'Trưởng Phòng', 'manager', null, { scores: EMPTY }), scoreRow(2, 'Quản Lý Một', 'head', T1)],
    });
    expect(r.convertHead).toBe(false);
    expect(r.head.userId).toBe(uid(1));
    expect(names(r)[0]).toEqual(['Quản Lý Một', 'Ánh']);
    expect(r.teams[0]!.rows[0]!.scores).toEqual(FULL);
  });
});
