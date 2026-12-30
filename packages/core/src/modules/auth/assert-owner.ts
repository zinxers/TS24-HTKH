import type { CurrentUser } from '@ts24-htkh/shared';
import { ConflictError } from '../../errors';

const MSG_OTHER_ACCOUNT = 'Trình duyệt đã đăng nhập tài khoản khác. Tải lại trang rồi gửi lại.';

/** `ownerId` là chủ dữ liệu trên máy gửi; tab mở từ bản cũ không gửi thì cho qua. */
export function assertOwner(actor: CurrentUser, ownerId: string | undefined): void {
  if (ownerId !== undefined && ownerId !== actor.id) throw new ConflictError(MSG_OTHER_ACCOUNT);
}
