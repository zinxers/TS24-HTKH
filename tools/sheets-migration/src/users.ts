import { checkHeader, dataRows, normEmail } from './cells';
import { HEADERS, type Reject, type Role, type UserIn } from './model';

const ROLES: Record<string, Role> = { 'Trưởng phòng': 'head', 'Quản lý': 'manager', 'Nhân Viên': 'staff' };
const STATUSES: Record<string, 'active' | 'locked'> = { 'Hoạt động': 'active', 'Khóa': 'locked' };

export function mapUsers(matrix: string[][]): { users: UserIn[]; rejects: Reject[] } {
  checkHeader('USER', matrix[0] ?? [], HEADERS.USER);
  const users: UserIn[] = [];
  const rejects: Reject[] = [];
  const seen = new Set<string>();
  for (const { row, cells } of dataRows(matrix)) {
    const c = (i: number) => (cells[i] ?? '').trim();
    const email = normEmail(c(0));
    const role = ROLES[c(1)];
    const status = STATUSES[c(5)];
    const team = c(3) || null;
    const failed = c(6) === '' ? 0 : Number(c(6));
    const reason = !email ? 'Email trống'
      : seen.has(email) ? 'Email trùng'
        : !role ? 'Chức vụ không hợp lệ'
          : !status ? 'Trạng thái không hợp lệ'
            : role === 'head' && team ? 'Trưởng phòng không được có team'
              : role !== 'head' && !team ? 'Thiếu team'
                : !Number.isInteger(failed) || failed < 0 ? 'Số lần đăng nhập sai không hợp lệ'
                  : null;
    if (reason || !role || !status) { rejects.push({ tab: 'USER', row, reason: reason ?? '' }); continue; }
    seen.add(email);
    users.push({ email, fullName: c(2), role, teamName: team, status, password: c(4) || null, failedLoginCount: failed });
  }
  const heads = users.filter((u) => u.role === 'head').length;
  if (heads !== 1) rejects.push({ tab: 'USER', row: 1, reason: `Cần đúng 1 Trưởng phòng, có ${heads}` });
  return { users, rejects };
}
