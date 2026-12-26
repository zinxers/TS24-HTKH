import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { CurrentUser } from '@ts24-htkh/shared';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { AppShell } from './AppShell';

const path = vi.hoisted(() => ({ current: '/' }));
const replace = vi.fn();
// Router ổn định giữa các lần render, như useRouter thật của Next.
const router = { replace: (...args: unknown[]) => replace(...args) };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => path.current }));

const USER: CurrentUser = {
  id: 'u1',
  email: 'quan.ly.1@example.com',
  fullName: 'Trần Thị Quản Lý Một',
  role: 'manager',
  teamId: 't1',
  avatarKey: null,
};

function Child() {
  const { me, setMe, setNotice } = useCurrentUser();
  return (
    <div>
      <p>Tên: {me.fullName}</p>
      <button type="button" onClick={() => setNotice('Lỗi X')}>báo lỗi</button>
      <button type="button" onClick={() => setNotice(null)}>xóa lỗi</button>
      <button type="button" onClick={() => setMe({ ...me, fullName: 'Tên Mới' })}>đổi tên</button>
    </div>
  );
}

const shell = () =>
  render(
    <AppShell userMenu={<span>menu</span>} passwordGate={<p>cổng đổi mật khẩu</p>}>
      <Child />
    </AppShell>,
  );

beforeEach(() => {
  vi.restoreAllMocks();
  replace.mockReset();
  path.current = '/';
});

describe('AppShell', () => {
  it('panel có lớp nền kính riêng, ẩn với trình đọc màn hình', () => {
    vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
    const { container } = shell();
    expect(container.querySelector('.panel > .panel-bg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('đang chờ me: khung chờ, chưa render con', () => {
    vi.spyOn(apiClient.auth, 'me').mockReturnValue(new Promise(() => {}));
    shell();
    expect(screen.getByRole('status', { name: 'Đang tải' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText(/^Tên:/)).toBeNull();
    expect(screen.queryByText('menu')).toBeNull();
  });

  it('nút đầu trang bỏ qua thanh điều hướng, đưa focus vào nội dung', async () => {
    vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
    shell();
    await screen.findByText(/^Tên:/);
    const skip = screen.getByRole('button', { name: 'Bỏ qua tới nội dung' });
    expect(document.querySelector('button, a[href]')).toBe(skip);
    fireEvent.click(skip);
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('khung chờ có câu báo tải lâu', () => {
    vi.spyOn(apiClient.auth, 'me').mockReturnValue(new Promise(() => {}));
    shell();
    expect(screen.getByText('Mạng chậm, vẫn đang tải…')).toHaveClass('sk-slow');
  });

  it('me manager ở /kpi: con thấy người dùng, dock có KPI theo team, có userMenu', async () => {
    vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
    path.current = '/kpi';
    shell();
    expect(await screen.findByText('Tên: Trần Thị Quản Lý Một')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'KPI theo team' })).toBeInTheDocument();
    expect(screen.getByText('menu')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('/kpi/rates + manager: có rail Điều hướng chính và dock Báo cáo KPI', async () => {
    vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
    path.current = '/kpi/rates';
    shell();
    await screen.findByText(/^Tên:/);
    expect(screen.getByRole('navigation', { name: 'Điều hướng chính' })).toBeInTheDocument();
    const dock = screen.getByRole('navigation', { name: 'Báo cáo KPI' });
    expect(within(dock).getByRole('link', { name: 'Đơn giá KPI' })).toHaveAttribute('aria-current', 'page');
  });

  it('trang chủ: không có dock', async () => {
    vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
    shell();
    await screen.findByText(/^Tên:/);
    expect(screen.queryByRole('navigation', { name: 'Báo cáo KPI' })).toBeNull();
  });

  it('me chưa tải: rail không có link, không dock, có khung chờ', () => {
    vi.spyOn(apiClient.auth, 'me').mockReturnValue(new Promise(() => {}));
    path.current = '/kpi';
    shell();
    expect(within(screen.getByRole('navigation', { name: 'Điều hướng chính' })).queryAllByRole('link')).toHaveLength(0);
    expect(screen.queryByRole('navigation', { name: 'Báo cáo KPI' })).toBeNull();
    expect(screen.getByRole('status', { name: 'Đang tải' })).toBeInTheDocument();
  });

  describe('chỗ giữ cho dock khi chưa có người dùng', () => {
    const hold = () => document.querySelector('.dock-hold');

    it('mục có tab con: giữ chỗ, có dock thật thì bỏ', async () => {
      vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
      path.current = '/kpi';
      shell();
      expect(hold()).toHaveAttribute('aria-hidden', 'true');
      await screen.findByRole('navigation', { name: 'Báo cáo KPI' });
      expect(hold()).toBeNull();
    });

    it.each(['/', '/schedule'])('%s không có tab con: không giữ chỗ', (at) => {
      vi.spyOn(apiClient.auth, 'me').mockReturnValue(new Promise(() => {}));
      path.current = at;
      shell();
      expect(hold()).toBeNull();
    });
  });

  it('thông báo chung là toast trong .toasts; nút Đóng thông báo gỡ toast', async () => {
    vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
    shell();
    fireEvent.click(await screen.findByRole('button', { name: 'báo lỗi' }));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Lỗi X');
    expect(alert.closest('.toasts')).not.toBeNull();
    fireEvent.click(within(alert).getByRole('button', { name: 'Đóng thông báo' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('nội dung có class view-enter và gắn lại khi đổi đường dẫn', async () => {
    vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
    const { rerender } = shell();
    const first = (await screen.findByText(/^Tên:/)).closest('.content');
    expect(first).toHaveClass('view-enter');
    path.current = '/kpi';
    rerender(
      <AppShell userMenu={<span>menu</span>} passwordGate={<p>cổng đổi mật khẩu</p>}>
        <Child />
      </AppShell>,
    );
    const second = (await screen.findByText(/^Tên:/)).closest('.content');
    expect(second).toHaveClass('view-enter');
    expect(second).not.toBe(first);
  });

  it('401 và logout ok: logout một lần rồi về /login', async () => {
    vi.spyOn(apiClient.auth, 'me').mockRejectedValue(new ApiError('AUTH', 401, 'Hết phiên'));
    const logout = vi.spyOn(apiClient.auth, 'logout').mockResolvedValue(undefined);
    shell();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('401 và logout lỗi: hiện lỗi, không chuyển trang', async () => {
    vi.spyOn(apiClient.auth, 'me').mockRejectedValue(new ApiError('AUTH', 401, 'Hết phiên'));
    vi.spyOn(apiClient.auth, 'logout').mockRejectedValue(new ApiError('INTERNAL', 500, 'Lỗi máy chủ'));
    shell();
    expect(await screen.findByRole('alert')).toHaveTextContent('Lỗi máy chủ');
    expect(replace).not.toHaveBeenCalled();
  });

  it('phải đổi mật khẩu: hiện passwordGate, không render con, không đăng xuất, không có Thử lại', async () => {
    vi.spyOn(apiClient.auth, 'me').mockRejectedValue(
      new ApiError('PASSWORD_CHANGE_REQUIRED', 403, 'Bạn cần đổi mật khẩu trước khi tiếp tục'),
    );
    const logout = vi.spyOn(apiClient.auth, 'logout').mockResolvedValue(undefined);
    shell();
    expect(await screen.findByText('cổng đổi mật khẩu')).toBeInTheDocument();
    expect(screen.queryByText(/^Tên:/)).toBeNull();
    expect(screen.queryByText('menu')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(logout).not.toHaveBeenCalled();
  });

  it('me lỗi 500: hiện lỗi + Thử lại; bấm thì gọi lại và render con', async () => {
    const me = vi
      .spyOn(apiClient.auth, 'me')
      .mockRejectedValueOnce(new ApiError('INTERNAL', 500, 'Lỗi máy chủ'))
      .mockResolvedValueOnce(USER);
    shell();
    expect(await screen.findByRole('alert')).toHaveTextContent('Lỗi máy chủ');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Tên: Trần Thị Quản Lý Một')).toBeInTheDocument();
    expect(me).toHaveBeenCalledTimes(2);
    expect(replace).not.toHaveBeenCalled();
  });

  it('con gọi setNotice: hiện thông báo', async () => {
    vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
    shell();
    fireEvent.click(await screen.findByRole('button', { name: 'báo lỗi' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Lỗi X');
  });

  it('thông báo chung có data-notice; xóa thì gỡ khỏi DOM sau khi trượt ra', async () => {
    vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
    shell();
    fireEvent.click(await screen.findByRole('button', { name: 'báo lỗi' }));
    expect(screen.getByRole('alert')).toHaveAttribute('data-notice');
    fireEvent.click(screen.getByRole('button', { name: 'xóa lỗi' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('con gọi setMe: thấy tên mới', async () => {
    vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
    shell();
    fireEvent.click(await screen.findByRole('button', { name: 'đổi tên' }));
    expect(await screen.findByText('Tên: Tên Mới')).toBeInTheDocument();
  });

  it('đổi trang: thông báo chung bị xóa', async () => {
    vi.spyOn(apiClient.auth, 'me').mockResolvedValue(USER);
    const ui = () => (
      <AppShell userMenu={<span>menu</span>} passwordGate={<p>cổng đổi mật khẩu</p>}>
        <Child />
      </AppShell>
    );
    const { rerender } = render(ui());
    fireEvent.click(await screen.findByRole('button', { name: 'báo lỗi' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Lỗi X');
    path.current = '/team';
    rerender(ui());
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('StrictMode + me 401: chỉ đăng xuất một lần', async () => {
    vi.spyOn(apiClient.auth, 'me').mockRejectedValue(new ApiError('AUTH', 401, 'Hết phiên'));
    const logout = vi.spyOn(apiClient.auth, 'logout').mockResolvedValue(undefined);
    render(
      <StrictMode>
        <AppShell userMenu={<span>menu</span>} passwordGate={<p>cổng đổi mật khẩu</p>}>
          <Child />
        </AppShell>
      </StrictMode>,
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
