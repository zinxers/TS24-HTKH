import { describe, expect, it } from 'vitest';
import { HEADERS } from './model';
import { mapUsers } from './users';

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
    expect(r.users.map((u) => [u.email, u.role, u.status, u.teamName, u.password, u.failedLoginCount])).toEqual([
      ['a@example.com', 'head', 'active', null, 'pw', 0],
      ['m@example.com', 'manager', 'active', 'Team A', null, 2],
      ['b@example.com', 'staff', 'locked', 'Team A', 'x', 0],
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
  it('hai dòng Trưởng phòng, một bị từ chối vì lý do khác: vẫn báo có 2', () => {
    const r = mapUsers(sheet(
      ['a@example.com', 'Trưởng phòng', 'A', '', '', 'Hoạt động', ''],
      ['b@example.com', 'Trưởng phòng', 'B', 'T', '', 'Hoạt động', ''],
    ));
    expect(r.rejects.map((x) => x.reason)).toContain('Cần đúng 1 Trưởng phòng, có 2');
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
    expect(r.rejects.map((x) => x.row)).toEqual([3, 4, 5, 6, 7, 8, 1]);
  });
  it('họ tên chuẩn hóa NFC và cắt khoảng trắng', () => {
    const r = mapUsers(sheet(['a@example.com', 'Trưởng phòng', '  Nguye\u0302\u0303n A ', '', '', 'Hoạt động', '']));
    expect(r.users[0]!.fullName).toBe('Nguyễn A');
  });
  it('Trưởng phòng duy nhất bị từ chối vì lý do khác thì không thêm lỗi "Cần đúng 1"', () => {
    const r = mapUsers(sheet(['a@example.com', 'Trưởng phòng', 'A', '', '', 'Lạ', '']));
    expect(r.rejects).toHaveLength(1);
    expect(r.rejects[0]).toMatchObject({ row: 2, reason: 'Trạng thái không hợp lệ' });
  });
  it('không có dòng Trưởng phòng nào thì vẫn báo cần đúng 1', () => {
    expect(mapUsers(sheet(['b@example.com', 'Nhân Viên', 'B', 'T', '', 'Hoạt động', ''])).rejects.map((x) => x.reason)).toEqual(['Cần đúng 1 Trưởng phòng, có 0']);
  });
});
