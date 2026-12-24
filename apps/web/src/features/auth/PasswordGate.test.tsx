import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { PasswordGate } from './PasswordGate';

const replace = vi.fn();
const router = { replace: (...args: unknown[]) => replace(...args) };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const realLocation = window.location;
const reload = vi.fn();
const dialog = () => screen.getAllByRole('dialog')[0]!;

function fill(current: string, next: string, again = next) {
  const set = (label: string, value: string) =>
    fireEvent.change(within(dialog()).getByLabelText(label), { target: { value } });
  set('Mật khẩu hiện tại', current);
  set('Mật khẩu mới', next);
  set('Nhập lại mật khẩu mới', again);
  fireEvent.submit(dialog().querySelector('form')!);
}
const confirm = () =>
  fireEvent.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Đổi mật khẩu' }));

beforeEach(() => {
  vi.restoreAllMocks();
  replace.mockReset();
  reload.mockReset();
  Object.defineProperty(window, 'location', { value: { ...realLocation, reload }, configurable: true });
});
afterEach(() => Object.defineProperty(window, 'location', { value: realLocation, configurable: true }));

describe('PasswordGate', () => {
  it('nêu lý do phải đổi và nút Hủy làm gì', () => {
    render(<PasswordGate />);
    expect(dialog()).toHaveTextContent(
      'Mật khẩu này do người khác đặt cho bạn. Đặt mật khẩu mới của riêng bạn để tiếp tục. Bấm Hủy sẽ đăng xuất.',
    );
  });

  it('Hủy: đăng xuất rồi về /login', async () => {
    const logout = vi.spyOn(apiClient.auth, 'logout').mockResolvedValue(undefined);
    render(<PasswordGate />);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Hủy' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('Hủy mà đăng xuất lỗi: hộp hiện lại với câu lỗi, không chuyển trang', async () => {
    vi.spyOn(apiClient.auth, 'logout').mockRejectedValue(new ApiError('INTERNAL', 500, 'Lỗi máy chủ'));
    render(<PasswordGate />);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Hủy' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Lỗi máy chủ');
    expect(dialog()).not.toHaveClass('closing');
    expect(replace).not.toHaveBeenCalled();
  });

  it('điền đúng: xác nhận rồi mới gọi API, xong thì tải lại trang', async () => {
    const change = vi.spyOn(apiClient.me, 'changePassword').mockResolvedValue(undefined);
    render(<PasswordGate />);
    fill('mat-khau-cu', 'mat-khau-moi');
    expect(change).not.toHaveBeenCalled();
    confirm();
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(change).toHaveBeenCalledWith('mat-khau-cu', 'mat-khau-moi');
  });

  it('đổi xong, trang chưa tải lại: khung chờ thay form, không gửi lại được', async () => {
    vi.spyOn(apiClient.me, 'changePassword').mockResolvedValue(undefined);
    render(<PasswordGate />);
    fill('mat-khau-cu', 'mat-khau-moi');
    confirm();
    expect(await screen.findByRole('status')).toBeInTheDocument();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('Mật khẩu hiện tại')).toBeNull();
  });

  it('Hủy, đang chờ đăng xuất: hiện khung chờ', async () => {
    vi.spyOn(apiClient.auth, 'logout').mockReturnValue(new Promise(() => {}));
    render(<PasswordGate />);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Hủy' }));
    expect(await screen.findByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lỗi 400: hiện câu của server, hộp còn mở, không tải lại', async () => {
    vi.spyOn(apiClient.me, 'changePassword').mockRejectedValue(
      new ApiError('VALIDATION', 400, 'Mật khẩu hiện tại không đúng'),
    );
    render(<PasswordGate />);
    fill('sai', 'mat-khau-moi');
    confirm();
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Mật khẩu hiện tại không đúng');
    expect(reload).not.toHaveBeenCalled();
  });

  it('hai lần nhập không khớp: báo lỗi, không hỏi xác nhận; sửa lại thì được', () => {
    render(<PasswordGate />);
    fill('mat-khau-cu', 'mat-khau-moi', 'mat-khau-khac');
    expect(within(dialog()).getByRole('alert')).toHaveTextContent('Hai lần nhập mật khẩu không khớp');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    fill('mat-khau-cu', 'mat-khau-moi');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getAllByRole('dialog')).toHaveLength(2);
  });

  it('ô mật khẩu có autocomplete đúng loại', () => {
    render(<PasswordGate />);
    const auto = (label: string) => within(dialog()).getByLabelText(label).getAttribute('autocomplete');
    expect(auto('Mật khẩu hiện tại')).toBe('current-password');
    expect(auto('Mật khẩu mới')).toBe('new-password');
    expect(auto('Nhập lại mật khẩu mới')).toBe('new-password');
  });
});
