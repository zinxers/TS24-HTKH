import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { resizeAvatar } from './resize-image';
import { UserMenu } from './UserMenu';

vi.mock('./resize-image', () => ({ resizeAvatar: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const USER = { id: 'u1', email: 'nhan.vien.1a@example.com', fullName: 'Lê Văn Một A', role: 'staff' as const, teamId: 't1', avatarKey: null };
/** Chỉ Trưởng phòng được đổi họ tên. */
const HEAD = { ...USER, role: 'head' as const, teamId: null };
const realLocation = window.location;

function rename(to: string) {
  fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Sửa họ tên' }));
  fireEvent.change(screen.getByLabelText('Họ tên'), { target: { value: to } });
  fireEvent.submit(screen.getByRole('dialog', { name: 'Sửa họ tên' }).querySelector('form')!);
  fireEvent.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Lưu' }));
}

beforeEach(() => vi.restoreAllMocks());
afterEach(() => Object.defineProperty(window, 'location', { value: realLocation, configurable: true }));

describe('UserMenu', () => {
  describe('nút trên AppBar', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-14T01:00:00Z')); // 08:00 giờ Việt Nam
    });
    afterEach(() => vi.useRealTimers());

    it('lời chào theo giờ + họ tên, không có vai trò, không caret', () => {
      renderWithUser(<UserMenu />, USER);
      const btn = screen.getByRole('button', { name: 'Tài khoản Lê Văn Một A' });
      expect(btn).toHaveClass('hello');
      expect(btn).toHaveTextContent('Chào buổi sáng');
      expect(btn).toHaveTextContent('Lê Văn Một A');
      expect(btn).not.toHaveTextContent('Nhân Viên');
      expect(btn).not.toHaveTextContent('▾');
    });
  });

  it('có ảnh: nút tài khoản hiện ảnh của mình, tên truy cập không đổi', () => {
    renderWithUser(<UserMenu />, { ...USER, avatarKey: 'k1' });
    const btn = screen.getByRole('button', { name: 'Tài khoản Lê Văn Một A' });
    expect(btn.querySelector('.avatar img')).toHaveAttribute('src', '/api/v1/users/u1/avatar?v=k1');
  });

  it('đổi tên thành công: setMe với tên mới và nút hiện tên mới', async () => {
    const updated = { ...HEAD, fullName: 'Tên Mới' };
    vi.spyOn(apiClient.me, 'updateProfile').mockResolvedValue(updated);
    const { value } = renderWithUser(<UserMenu />, HEAD);
    rename('Tên Mới');
    expect(await screen.findByRole('button', { name: 'Tài khoản Tên Mới' })).toBeInTheDocument();
    expect(value.setMe).toHaveBeenCalledWith(updated);
  });

  it('hết phiên (401) khi sửa tên: tải lại trang', async () => {
    const reload = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...realLocation, reload }, configurable: true });
    vi.spyOn(apiClient.me, 'updateProfile').mockRejectedValue(new ApiError('AUTH', 401, 'hết hạn'));
    renderWithUser(<UserMenu />, HEAD);
    rename('Tên Mới');
    await waitFor(() => expect(reload).toHaveBeenCalled());
  });

  it('đăng xuất lỗi: đóng menu, trả focus về nút và báo lỗi', async () => {
    vi.spyOn(apiClient.auth, 'logout').mockRejectedValue(new ApiError('INTERNAL', 500, 'Lỗi máy chủ'));
    const { value } = renderWithUser(<UserMenu />, USER);
    const btn = screen.getByRole('button', { name: /^Tài khoản / });
    fireEvent.click(btn);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Đăng xuất' }));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(btn).toHaveFocus();
    expect(value.setNotice).toHaveBeenLastCalledWith('Đăng xuất không thành công: Lỗi máy chủ');
  });

  it('menu chỉ chứa mục chọn; họ tên, email và nút Hủy nằm ngoài role=menu', () => {
    renderWithUser(<UserMenu />, USER);
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    const menu = screen.getByRole('menu', { name: 'Tài khoản' });
    expect(within(menu).queryByText(/nhan\.vien\.1a@example\.com/)).not.toBeInTheDocument();
    expect(within(menu).queryByRole('button', { name: 'Hủy' })).not.toBeInTheDocument();
    expect(menu).toHaveAccessibleDescription(/Lê Văn Một A.*nhan\.vien\.1a@example\.com/);
  });
});

describe('UserMenu: ảnh đại diện', () => {
  const BLOB = new Blob(['x'], { type: 'image/jpeg' });
  const confirm = (label: string) =>
    fireEvent.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: label }));
  const openMenu = (item: string) => {
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    fireEvent.click(screen.getByRole('menuitem', { name: item }));
    return screen.getByRole('dialog', { name: item });
  };
  async function pickAndSave() {
    const dialog = openMenu('Ảnh đại diện');
    fireEvent.change(dialog.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'a.png')] } });
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Lưu' })).toBeEnabled());
    fireEvent.submit(dialog.querySelector('form')!);
    return dialog;
  }
  const closed = () => waitFor(() => expect(document.querySelector('input[type=file]')).toBeNull());

  beforeEach(() => {
    vi.mocked(resizeAvatar).mockResolvedValue(BLOB);
    URL.createObjectURL = () => 'blob:1';
    URL.revokeObjectURL = () => {};
  });

  it('Trưởng phòng: mục "Ảnh đại diện" nằm trên "Sửa họ tên"', () => {
    renderWithUser(<UserMenu />, HEAD);
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Ảnh đại diện', 'Sửa họ tên', 'Đổi mật khẩu', 'Đăng xuất']);
  });

  it.each(['staff', 'manager'] as const)('%s: không có mục "Sửa họ tên"', (role) => {
    renderWithUser(<UserMenu />, { ...USER, role });
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Ảnh đại diện', 'Đổi mật khẩu', 'Đăng xuất']);
  });

  it('lưu: xác nhận rồi mới gọi API, setMe, đóng hộp', async () => {
    const updated = { ...USER, avatarKey: 'moi' };
    const set = vi.spyOn(apiClient.me, 'setAvatar').mockResolvedValue(updated);
    const { value } = renderWithUser(<UserMenu />, USER);
    await pickAndSave();
    expect(screen.getByText('Dùng ảnh này làm ảnh đại diện? Đồng nghiệp sẽ thấy ảnh.')).toBeInTheDocument();
    expect(set).not.toHaveBeenCalled();
    confirm('Lưu');
    await closed();
    expect(set).toHaveBeenCalledWith(BLOB);
    expect(value.setMe).toHaveBeenCalledWith(updated);
  });

  it('gỡ: xác nhận rồi mới gọi API, setMe, đóng hộp', async () => {
    const remove = vi.spyOn(apiClient.me, 'removeAvatar').mockResolvedValue(USER);
    const { value } = renderWithUser(<UserMenu />, { ...USER, avatarKey: 'k1' });
    fireEvent.click(within(openMenu('Ảnh đại diện')).getByRole('button', { name: 'Gỡ ảnh' }));
    expect(screen.getByText('Ảnh bị xóa hẳn. Tên của bạn sẽ hiện chữ cái đầu.')).toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();
    confirm('Gỡ ảnh');
    await closed();
    expect(value.setMe).toHaveBeenCalledWith(USER);
  });

  it.each(['Ảnh đại diện', 'Sửa họ tên'])('lỗi API: hiện trong hộp, giữ ảnh đã chọn; mở "%s" sau đó không còn lỗi cũ', async (next) => {
    vi.spyOn(apiClient.me, 'setAvatar').mockRejectedValue(new ApiError('INTERNAL', 500, 'Lỗi máy chủ'));
    const { value } = renderWithUser(<UserMenu />, HEAD);
    const dialog = await pickAndSave();
    confirm('Lưu');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Lỗi máy chủ');
    expect(dialog.querySelector('.avatar img')).toHaveAttribute('src', 'blob:1');
    expect(value.setMe).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    openMenu(next);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('UserMenu: đổi mật khẩu', () => {
  function submit() {
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Đổi mật khẩu' }));
    const form = screen.getByRole('dialog', { name: 'Đổi mật khẩu' });
    for (const [label, value] of [
      ['Mật khẩu hiện tại', 'mat-khau-cu'],
      ['Mật khẩu mới', 'mat-khau-moi'],
      ['Nhập lại mật khẩu mới', 'mat-khau-moi'],
    ] as const) {
      fireEvent.change(within(form).getByLabelText(label), { target: { value } });
    }
    fireEvent.submit(form.querySelector('form')!);
    fireEvent.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Đổi mật khẩu' }));
    return form;
  }

  it.each(['staff', 'manager', 'head'] as const)('%s: đổi được, đóng hộp và báo đã đổi', async (role) => {
    const change = vi.spyOn(apiClient.me, 'changePassword').mockResolvedValue(undefined);
    const { value } = renderWithUser(<UserMenu />, { ...USER, role });
    submit();
    await waitFor(() => expect(screen.queryByLabelText('Mật khẩu hiện tại')).toBeNull());
    expect(change).toHaveBeenCalledWith('mat-khau-cu', 'mat-khau-moi');
    expect(value.setNotice).toHaveBeenCalledWith('Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.');
  });

  it('server từ chối: câu lỗi trong hộp, hộp còn mở', async () => {
    vi.spyOn(apiClient.me, 'changePassword').mockRejectedValue(
      new ApiError('VALIDATION', 400, 'Mật khẩu hiện tại không đúng'),
    );
    const { value } = renderWithUser(<UserMenu />, USER);
    const form = submit();
    expect(await within(form).findByRole('alert')).toHaveTextContent('Mật khẩu hiện tại không đúng');
    expect(value.setNotice).not.toHaveBeenCalled();
  });
});
