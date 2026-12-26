import type { UserRow } from '@ts24-htkh/db';
import type { CurrentUser } from '@ts24-htkh/shared';
import type { UserStore } from '../../unit-of-work';

/** Kho người dùng giả cho test service: hàng đang hoạt động dựng từ CurrentUser, sửa `rows` để đổi dữ liệu trong DB. */
export function fakeActors(...actors: CurrentUser[]): {
  rows: Map<string, UserRow>;
  locks: string[];
  users: UserStore;
} {
  const rows = new Map(
    actors.map((a): [string, UserRow] => [
      a.id,
      {
        id: a.id,
        email: a.email,
        full_name: a.fullName,
        role: a.role,
        team_id: a.teamId,
        status: 'active',
        failed_login_count: 0,
        login_blocked_until: null,
        avatar_key: a.avatarKey,
        employee_code: null,
        must_change_password: false,
        created_at: '2026-11-18T00:00:00.000Z',
        updated_at: '2026-11-18T00:00:00.000Z',
        deleted_at: null,
        deleted_by: null,
      },
    ]),
  );
  const locks: string[] = [];
  const users = {
    findByIdForUpdate: async (id: string) => {
      locks.push(id);
      const row = rows.get(id);
      return row && !row.deleted_at ? { ...row } : null;
    },
  } as unknown as UserStore;
  return { rows, locks, users };
}
