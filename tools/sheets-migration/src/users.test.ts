import { describe, expect, it } from 'vitest';
import { HEADERS } from './model';
import { addPlaceholders, mapUsers } from './users';

const H = [...HEADERS.USER];
const sheet = (...rows: string[][]) => [H, ...rows];

describe('mapUsers', () => {
  it('đổi 3 dòng hợp lệ', () => {
    const r = mapUsers(sheet(
      ['a@example.com', 'Trưởng phòng', 'A', '', 'pw', 'Hoạt động', ''],
      ['m@example.com', 'Quản lý', 'M', 'Team A', '', 'Hoạt động', '2'],
      [' B@Example.com ', 'Nhân Viên', 'B', 'Team A', 'x', 'Khóa', '0'],
    ));
    expect(r.rejects).toEqual([]);
    expect(r.users.map((u) => [u.email, u.role, u.status, u.teamName, u.password, u.failedLoginCount, u.placeholder])).toEqual([
      ['a@example.com', 'head', 'active', null, 'pw', 0, false],
      ['m@example.com', 'manager', 'active', 'Team A', null, 2, false],
      ['b@example.com', 'staff', 'locked', 'Team A', 'x', 0, false],
    ]);
  });
  it('từ chối chức vụ lạ', () => {
    const r = mapUsers(sheet(
      ['a@example.com', 'Trưởng phòng', 'A', '', '', 'Hoạt động', ''],
      ['g@example.com', 'Giám đốc', 'G', 'Team A', '', 'Hoạt động', ''],
    ));
    expect(r.rejects).toHaveLength(1);
    expect(r.rejects[0]).toMatchObject({ tab: 'USER', row: 3 });
    expect(r.rejects[0]!.reason).toContain('Chức vụ');
  });
  it('từ chối hai head', () => {
    const r = mapUsers(sheet(
      ['a@example.com', 'Trưởng phòng', 'A', '', '', 'Hoạt động', ''],
      ['b@example.com', 'Trưởng phòng', 'B', '', '', 'Hoạt động', ''],
    ));
    expect(r.rejects.map((x) => x.row)).toEqual([1]);
  });
  it('từ chối email trùng, trạng thái lạ, team sai', () => {
    const r = mapUsers(sheet(
      ['a@example.com', 'Trưởng phòng', 'A', '', '', 'Hoạt động', ''],
      ['A@example.com', 'Nhân Viên', 'A2', 'T', '', 'Hoạt động', ''],
      ['c@example.com', 'Nhân Viên', 'C', 'T', '', 'Lạ', ''],
      ['d@example.com', 'Nhân Viên', 'D', '', '', 'Hoạt động', ''],
      ['e@example.com', 'Trưởng phòng', 'E', 'T', '', 'Hoạt động', ''],
      ['', 'Nhân Viên', 'F', 'T', '', 'Hoạt động', ''],
      ['g@example.com', 'Nhân Viên', 'G', 'T', '', 'Hoạt động', '-1'],
    ));
    expect(r.rejects.map((x) => x.row)).toEqual([3, 4, 5, 6, 7, 8]);
  });
});

describe('addPlaceholders', () => {
  const seen = [
    { email: 'x@example.com', fullName: 'Cũ', teamName: null, at: '2026-01-01T00:00:00.000Z' },
    { email: 'x@example.com', fullName: 'Mới', teamName: 'Team B', at: '2026-02-01T00:00:00.000Z' },
  ];
  it('sinh giữ chỗ từ mục mới nhất', () => {
    const r = addPlaceholders([], seen);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ email: 'x@example.com', fullName: 'Mới', teamName: 'Team B', role: 'staff', status: 'locked', password: null, placeholder: true });
  });
  it('mục mới nhất không có team thì lấy team của mục mới nhất có team', () => {
    const r = addPlaceholders([], [
      { ...seen[1]!, at: '2026-01-01T00:00:00.000Z' },
      { ...seen[0]!, fullName: 'Mới nhất', at: '2026-03-01T00:00:00.000Z' },
      { email: 'x@example.com', fullName: '', teamName: null, at: '' },
    ]);
    expect(r[0]).toMatchObject({ fullName: 'Mới nhất', teamName: 'Team B' });
  });
  it('không mục nào có team thì teamName null (khi ghi lấy team sort_order nhỏ nhất)', () => {
    const r = addPlaceholders([], [{ ...seen[0]!, email: ' Y@Example.com ' }]);
    expect(r[0]).toMatchObject({ email: 'y@example.com', teamName: null });
  });
  it('email đã có không sinh giữ chỗ', () => {
    const u = mapUsers(sheet(['x@example.com', 'Trưởng phòng', 'X', '', '', 'Hoạt động', ''])).users;
    expect(addPlaceholders(u, [{ ...seen[0]!, email: 'X@Example.com' }])).toEqual(u);
  });
});
