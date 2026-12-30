'use client';

import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '../../components/Avatar';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { greeting } from '../../components/shell/greeting';
import { usePopover } from '../../components/usePopover';
import { apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { batchRunning } from '../ts24/batch-lock';
import { AvatarDialog } from './AvatarDialog';
import { CHANGE_PASSWORD_CONFIRM, ChangePasswordDialog } from './ChangePasswordDialog';
import { clearDeviceData, deviceData } from './device-data';
import { LogoutButton, useLogout } from './LogoutButton';
import { ROLE_LABEL } from '../accounts/labels';
import { useConfirmAction } from '../../components/useConfirmAction';
import { ProfileDialog } from './ProfileDialog';

const WIDTH = 260;

/** Avatar + lời chào + họ tên ở đầu AppBar; mở menu Ảnh đại diện / Sửa họ tên / Đổi mật khẩu / Đăng xuất. Người dùng lấy từ context. */
export function UserMenu() {
  const { me: user, setMe, setNotice } = useCurrentUser();
  const { pos, container, triggerRef, menuRef, open, toggle, close, onKeyDown } = usePopover(WIDTH);
  const [dialog, setDialog] = useState<'avatar' | 'name' | 'password' | null>(null);
  const metaId = useId();
  // Hết phiên khi sửa: tải lại trang để màn hình chạy luồng 401 của nó.
  const action = useConfirmAction(() => window.location.reload());

  function openDialog(which: 'avatar' | 'name' | 'password') {
    close();
    action.setError(null);
    setDialog(which);
  }
  const closeDialog = () => setDialog(null);
  const logout = useLogout(setNotice);

  /** Lô TS24 đang chạy (mọi tab) thì báo và trả true: chưa cho đăng xuất. */
  async function blockedByBatch(): Promise<boolean> {
    if (!(await batchRunning(user.id))) return false;
    setNotice('Lô TS24 đang chạy. Dừng lô hoặc đợi xong rồi đăng xuất.');
    return true;
  }

  /** Lô có thể vừa bắt đầu ở tab khác trong lúc hộp hỏi đang mở: kiểm lại. */
  async function confirmedLogout(onDone?: () => void): Promise<void> {
    if (!(await blockedByBatch())) await logout(onDone);
  }

  /** Máy còn nháp KPI hoặc lô Excel thì hỏi giữ hay xóa trước khi đăng xuất. */
  async function askLogout(): Promise<boolean> {
    if (await blockedByBatch()) {
      close();
      return true;
    }
    const { draft, batch, unknown } = deviceData(user.id);
    if (draft + batch === 0) return false;
    close();
    const left = [draft > 0 && `${draft} dòng KPI chưa gửi`, batch > 0 && `${batch} dòng của lô Excel gần nhất`];
    action.ask({
      title: 'Đăng xuất?',
      highlight: `Máy này còn ${left.filter(Boolean).join(' và ')}.`,
      message: `Dùng máy chung thì nên xóa để người sau không đọc được.${unknown > 0 ? '\nLô còn dòng chưa rõ: kiểm tra trên TS24 trước khi xóa.' : ''}`,
      confirmLabel: 'Xóa và đăng xuất',
      danger: true,
      alt: { label: 'Giữ và đăng xuất', run: () => confirmedLogout() },
      run: () => confirmedLogout(() => clearDeviceData(user.id)),
    });
    return true;
  }

  return (
    <>
      <button
        ref={triggerRef}
        className="hello"
        type="button"
        aria-label={`Tài khoản ${user.fullName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
      >
        <Avatar userId={user.id} fullName={user.fullName} avatarKey={user.avatarKey} size={54} />
        <span className="hello-text">
          <small>{greeting(new Date())}</small>
          <b>{user.fullName}</b>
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
                {user.role === 'head' && (
                  <button role="menuitem" type="button" onClick={() => openDialog('name')}>
                    Sửa họ tên
                  </button>
                )}
                <button role="menuitem" type="button" onClick={() => openDialog('password')}>
                  Đổi mật khẩu
                </button>
                <LogoutButton
                  role="menuitem"
                  className=""
                  onAsk={askLogout}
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
      {dialog === 'password' && (
        <ChangePasswordDialog
          error={action.error}
          busy={action.busy}
          onCancel={closeDialog}
          onSubmit={(current, next) =>
            action.ask({
              ...CHANGE_PASSWORD_CONFIRM,
              run: async () => {
                await apiClient.me.changePassword(current, next);
                closeDialog();
                setNotice('Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.');
              },
            })
          }
        />
      )}
      <ConfirmDialog {...action.dialogProps} />
    </>
  );
}
