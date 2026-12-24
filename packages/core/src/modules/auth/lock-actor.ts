import type { UserRow } from '@ts24-htkh/db';
import type { CurrentUser } from '@ts24-htkh/shared';
import { AuthError } from '../../errors';
import type { UserStore } from '../../unit-of-work';
import { toCurrentUser } from './auth.dto';

type LockStore = Pick<UserStore, 'findByIdForUpdate'>;

/** Đầu mỗi transaction ghi: khóa và đọc lại người thao tác, vì vai trò, team, trạng thái có thể đổi sau khi request bắt đầu. */
export async function lockActor(users: LockStore, actorId: string): Promise<CurrentUser> {
  return assertActive(await users.findByIdForUpdate(actorId));
}

export async function lockActorAndTarget(
  users: LockStore,
  actorId: string,
  targetId: string,
): Promise<{ me: CurrentUser; target: UserRow | null }> {
  // Khóa theo thứ tự id để hai thao tác chéo nhau không deadlock.
  const rows = new Map<string, UserRow | null>();
  for (const id of [...new Set([actorId, targetId])].sort()) rows.set(id, await users.findByIdForUpdate(id));
  return { me: assertActive(rows.get(actorId)), target: rows.get(targetId) ?? null };
}

function assertActive(row: UserRow | null | undefined): CurrentUser {
  if (!row || row.status !== 'active') throw new AuthError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
  return toCurrentUser(row);
}
