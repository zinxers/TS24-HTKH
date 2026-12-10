'use client';

import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '../../components/Avatar';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { usePopover } from '../../components/usePopover';
import { apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { AvatarDialog } from './AvatarDialog';
import { LogoutButton } from './LogoutButton';
import { ROLE_LABEL } from '../accounts/labels';
import { useConfirmAction } from '../../components/useConfirmAction';
import { ProfileDialog } from './ProfileDialog';

const WIDTH = 260;

/** Avatar + họ tên (thu gọn: chỉ avatar) trong chân thanh bên; mở menu Ảnh đại diện / Sửa họ tên / Đăng xuất. Người dùng lấy từ context. */
export function UserMenu() {
  const { me: user, setMe, setNotice } = useCurrentUser();
  const { pos, container, triggerRef, menuRef, open, toggle, close, onKeyDown } = usePopover(WIDTH);
  const [dialog, setDialog] = useState<'avatar' | 'name' | null>(null);
  const metaId = useId();
  // Hết phiên khi sửa: tải lại trang để màn hình chạy luồng 401 của nó.
  const action = useConfirmAction(() => window.location.reload());

  function openDialog(which: 'avatar' | 'name') {
    close();
    action.setError(null);
    setDialog(which);
  }
  const closeDialog = () => setDialog(null);

  return (
    <>
      <button
        ref={triggerRef}
        className="who-btn"
        type="button"
        aria-label={`Tài khoản ${user.fullName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
      >
        <Avatar userId={user.id} fullName={user.fullName} avatarKey={user.avatarKey} size={36} />
        <span className="who-text">
          <span className="name">{user.fullName}</span>
          <span className="role">{ROLE_LABEL[user.role]}</span>
        </span>
        <span className="caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {pos &&
        createPortal(
          <div ref={menuRef} className="popover user" style={pos} onKeyDown={onKeyDown}>
            <div className="items">
              <div className="meta" id={metaId}>
                <b>{user.fullName}</b>
                {ROLE_LABEL[user.role]} · {user.email}
              </div>
              <div role="menu" aria-label="Tài khoản" aria-describedby={metaId}>
                <button role="menuitem" type="button" onClick={() => openDialog('avatar')}>
                  Ảnh đại diện
                </button>
                <button role="menuitem" type="button" onClick={() => openDialog('name')}>
                  Sửa họ tên
                </button>
                <LogoutButton
                  role="menuitem"
                  className=""
                  onError={(message) => {
                    // Nút đang khóa mất focus: lỗi thì đóng menu, focus về nút avatar, thông báo hiện trên màn hình.
                    if (message) close();
                    setNotice(message);
                  }}
                />
              </div>
            </div>
            <button type="button" className="cancel" onClick={close}>
              Hủy
            </button>
          </div>,
          container,
        )}
      {dialog === 'avatar' && (
        <AvatarDialog
          user={user}
          error={action.error}
          busy={action.busy}
          onError={action.setError}
          onCancel={closeDialog}
          onSave={(blob) =>
            action.ask({
              title: 'Đổi ảnh đại diện',
              message: 'Dùng ảnh này làm ảnh đại diện? Đồng nghiệp sẽ thấy ảnh.',
              confirmLabel: 'Lưu',
              run: async () => {
                setMe(await apiClient.me.setAvatar(blob));
                closeDialog();
              },
            })
          }
          onRemove={() =>
            action.ask({
              title: 'Gỡ ảnh đại diện?',
              message: 'Ảnh bị xóa hẳn. Tên của bạn sẽ hiện chữ cái đầu.',
              confirmLabel: 'Gỡ ảnh',
              danger: true,
              run: async () => {
                setMe(await apiClient.me.removeAvatar());
                closeDialog();
              },
            })
          }
        />
      )}
      {dialog === 'name' && (
        <ProfileDialog
          fullName={user.fullName}
          error={action.error}
          busy={action.busy}
          onCancel={closeDialog}
          onSubmit={(fullName) =>
            action.ask({
              title: 'Sửa họ tên',
              message: `Đổi họ tên thành “${fullName.trim()}”?`,
              confirmLabel: 'Lưu',
              run: async () => {
                const updated = await apiClient.me.updateProfile(fullName);
                setMe(updated);
                closeDialog();
              },
            })
          }
        />
      )}
      <ConfirmDialog {...action.dialogProps} />
    </>
  );
}
