'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageSkeleton } from '../../components/shell/PageSkeleton';
import { useConfirmAction } from '../../components/useConfirmAction';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { CHANGE_PASSWORD_CONFIRM, ChangePasswordDialog } from '../profile/ChangePasswordDialog';

/** Thay nội dung app khi mật khẩu do người khác đặt: đổi xong thì tải lại trang, Hủy thì đăng xuất (ADR-0019). */
export function PasswordGate() {
  const router = useRouter();
  const [waiting, setWaiting] = useState(false); // chờ tải lại trang hoặc đăng xuất: khung chờ thay hộp
  const reload = () => {
    setWaiting(true);
    window.location.reload();
  };
  const action = useConfirmAction(reload);

  async function leave() {
    action.setError(null);
    setWaiting(true);
    try {
      await apiClient.auth.logout();
    } catch (e) {
      action.setError(errorMessage(e));
      setWaiting(false);
      return;
    }
    router.replace('/login');
  }

  return (
    <>
      {waiting ? (
        <PageSkeleton />
      ) : (
        <ChangePasswordDialog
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
      )}
      <ConfirmDialog {...action.dialogProps} />
    </>
  );
}
