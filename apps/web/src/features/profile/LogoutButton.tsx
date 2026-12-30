'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BusyLabel } from '../../components/BusyLabel';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';

/**
 * Đăng xuất rồi về /login; `onDone` chỉ chạy khi đã đăng xuất xong. Lỗi thì gọi `onError` và ở lại.
 * Thành công thì promise không bao giờ xong: nơi gọi giữ trạng thái đang xử lý tới khi trang đổi,
 * nếu không người dùng gõ tiếp được và nháp vừa xóa bị ghi lại.
 */
export function useLogout(onError: (message: string | null) => void) {
  const router = useRouter();
  return async (onDone?: () => void): Promise<void> => {
    onError(null);
    try {
      await apiClient.auth.logout();
    } catch (e) {
      // Cookie còn thì chuyển về /login cũng bị proxy đưa lại `/`: báo lỗi và ở lại.
      onError(`Đăng xuất không thành công: ${errorMessage(e)}`);
      return;
    }
    onDone?.();
    router.replace('/login');
    await new Promise<never>(() => {});
  };
}

export function LogoutButton({
  onError,
  onAsk,
  className = 'text-btn',
  role,
}: {
  onError: (message: string | null) => void;
  /** Trả true: nơi gọi đã mở hộp hỏi hoặc báo lý do, nút không tự đăng xuất. */
  onAsk: () => Promise<boolean>;
  className?: string;
  role?: 'menuitem';
}) {
  const logout = useLogout(onError);
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true); // trước khi hỏi: bấm hai lần không gửi hai lần
    if (!(await onAsk())) await logout();
    setPending(false);
  }

  return (
    <button className={className} role={role} type="button" onClick={onClick} disabled={pending} aria-busy={pending}>
      <BusyLabel busy={pending} label="Đăng xuất" busyLabel="Đang đăng xuất…" />
    </button>
  );
}
