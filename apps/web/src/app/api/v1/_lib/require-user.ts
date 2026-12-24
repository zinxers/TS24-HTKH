import { getContainer, type CurrentUser } from '@ts24-htkh/core';
import { readSessionToken } from './session-cookie';

/** Gọi đầu tiên trong mọi route có xác thực. Chỉ route đổi mật khẩu truyền `allowPasswordChange`. */
export async function requireUser(opts?: { allowPasswordChange?: boolean }): Promise<CurrentUser> {
  return getContainer().authService.authenticate(await readSessionToken(), opts);
}
