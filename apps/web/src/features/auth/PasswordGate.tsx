'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useConfirmAction } from '../../components/useConfirmAction';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { CHANGE_PASSWORD_CONFIRM, ChangePasswordDialog } from '../profile/ChangePasswordDialog';

/** Thay nội dung app khi mật khẩu do người khác đặt: đổi xong thì tải lại trang, Hủy thì đăng xuất (ADR-0019). */
export function PasswordGate() {
  const router = useRouter();
  const reload = () => window.location.reload();
  const action = useConfirmAction(reload);
  const [attempt, setAttempt] = useState(0);

  async function leave() {
    action.setError(null);
    try {
      await apiClient.auth.logout();
    } catch (e) {
      action.setError(errorMessage(e));
      setAttempt((n) => n + 1); // hộp đã chạy animation đóng: dựng lại để hiện câu lỗi
      return;
    }
    router.replace('/login');
  }

  return (
    <>
      <ChangePasswordDialog
        key={attempt}
        hint="Mật khẩu này do người khác đặt cho bạn. Đặt mật khẩu mới của riêng bạn để tiếp tục. Bấm Hủy sẽ đăng xuất."
        error={action.error}
        busy={action.busy}
        onCancel={() => void leave()}
        onSubmit={(current, next) =>
          action.ask({
            ...CHANGE_PASSWORD_CONFIRM,
            run: async () => {
              await apiClient.me.changePassword(current, next);
              reload();
            },
          })
        }
      />
      <ConfirmDialog {...action.dialogProps} />
    </>
  );
}
