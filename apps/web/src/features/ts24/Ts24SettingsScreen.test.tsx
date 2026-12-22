import { type CurrentUser, type Ts24Settings, type Ts24Status, type Ts24TicketTemplate } from '@ts24-htkh/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { Ts24SettingsScreen as Screen } from './Ts24SettingsScreen';
import { LOAD_FAIL, expectRetry } from '../../test/retry';

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => nav }));

const ME: CurrentUser = { id: 's', email: 'minh@ts24.vn', fullName: 'Minh', role: 'staff', teamId: null, avatarKey: null };
const OUT: Ts24Status = { reachable: true, latencyMs: null, loggedIn: false, odooLogin: null, odooName: null, checkedAt: null };
const IN: Ts24Status = { reachable: true, latencyMs: 120, loggedIn: true, odooLogin: 'minh@ts24.vn', odooName: 'Minh', checkedAt: '2026-12-07T02:12:00Z' };
const P = (id: number, name: string) => ({ id, name });
const saved: Ts24TicketTemplate = {
  ticketType: P(1, 'Hỗ trợ'), tag: P(2, 'Hỗ trợ sử dụng'), team: P(3, 'Hỗ trợ kỹ thuật'),
  teamHead: null, user: null, subject: null, category: null, subCategory: null,
  manual: [], kenhCode: 'C', abbrev: 'OLD', nhom: '', logNote: 'x',
};
const SETTINGS: Ts24Settings = {
  auto: { abbrev: 'MINH', emailTicketType: P(9, 'Email HT (1500)'), team: P(3, 'Hỗ trợ kỹ thuật'), tag: P(2, 'Hỗ trợ sử dụng') },
  templates: { ticket: saved, email: null },
};

function setup(status: Ts24Status, props: { initialTab?: 'email' } = {}) {
  vi.spyOn(apiClient.ts24, 'status').mockResolvedValue(status);
  vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(SETTINGS);
  return renderWithUser(<Screen {...props} />, ME);
}
const dialog = () => screen.getAllByRole('dialog', { hidden: true }).at(-1)!;

const abbrev = () => screen.getByLabelText('Tên viết tắt');
const tab = (n: string) => screen.getByRole('tab', { name: n });

describe('Ts24SettingsScreen', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('chưa đăng nhập: ô mật khẩu và email web, không có Template', async () => {
    setup(OUT);
    expect(await screen.findByLabelText('Mật khẩu TS24')).toBeInTheDocument();
    expect(screen.getByText('minh@ts24.vn')).toBeInTheDocument();
    expect(screen.queryByText('Template của tôi')).toBeNull();
  });

  it('Đăng nhập gọi login rồi hiện Đã đăng nhập', async () => {
    setup(OUT);
    const login = vi.spyOn(apiClient.ts24, 'login').mockResolvedValue(IN);
    const pw = await screen.findByLabelText('Mật khẩu TS24');
    fireEvent.change(pw, { target: { value: 'secret-pw' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Đã đăng nhập')).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith('secret-pw');
    expect(screen.getByText('Template của tôi')).toBeInTheDocument();
    expect(screen.getByText(/09:12/)).toBeInTheDocument();
  });

  it('Đăng xuất chỉ gọi logout sau khi xác nhận', async () => {
    setup(IN);
    const logout = vi.spyOn(apiClient.ts24, 'logout').mockResolvedValue({ ok: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Đăng xuất TS24' }));
    expect(logout).not.toHaveBeenCalled();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Đăng xuất' }));
    await waitFor(() => expect(logout).toHaveBeenCalled());
  });

  it('Lưu bị API từ chối thì hiện lỗi', async () => {
    setup(IN);
    vi.spyOn(apiClient.ts24, 'saveTemplate').mockRejectedValue(new ApiError('VALIDATION', 400, 'Vui lòng chọn Ticket Type, Tags và Team'));
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu template' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu template' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Vui lòng chọn Ticket Type, Tags và Team');
  });

  it('TS24_AUTH khi lưu: giữ thay đổi, mở hộp đăng nhập, không tự gửi lại', async () => {
    setup(IN);
    const save = vi.spyOn(apiClient.ts24, 'saveTemplate').mockRejectedValue(new ApiError('TS24_AUTH', 401, 'Phiên TS24 đã hết hạn, vui lòng đăng nhập lại'));
    vi.spyOn(apiClient.ts24, 'login').mockResolvedValue(IN);
    fireEvent.change(await screen.findByLabelText('Tên viết tắt'), { target: { value: 'ZZ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu template' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu template' }));
    const login = await screen.findByRole('dialog', { name: 'Đăng nhập TS24', hidden: true });
    expect(abbrev()).toHaveValue('ZZ');
    fireEvent.change(within(login).getByLabelText('Mật khẩu TS24'), { target: { value: 'secret-pw' } });
    fireEvent.click(within(login).getByRole('button', { name: 'Đăng nhập' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Đăng nhập TS24', hidden: true })).toBeNull());
    expect(abbrev()).toHaveValue('ZZ');
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('TS24_AUTH khi Lấy thông tin: mở hộp đăng nhập, đăng nhập xong tự lấy lại', async () => {
    setup(IN);
    const info = vi.spyOn(apiClient.ts24, 'info').mockRejectedValueOnce(new ApiError('TS24_AUTH', 401, 'hết phiên')).mockResolvedValue({});
    vi.spyOn(apiClient.ts24, 'login').mockResolvedValue(IN);
    fireEvent.change(await screen.findByLabelText('Tên viết tắt'), { target: { value: 'ZZ' } });
    fireEvent.change(screen.getByPlaceholderText('TICKET/…'), { target: { value: 'TICKET/5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lấy thông tin' }));
    const login = await screen.findByRole('dialog', { name: 'Đăng nhập TS24', hidden: true });
    expect(abbrev()).toHaveValue('ZZ');
    fireEvent.change(within(login).getByLabelText('Mật khẩu TS24'), { target: { value: 'secret-pw' } });
    fireEvent.click(within(login).getByRole('button', { name: 'Đăng nhập' }));
    await waitFor(() => expect(info).toHaveBeenCalledTimes(2));
    expect(abbrev()).toHaveValue('ZZ');
  });

  it('Đăng nhập gặp 401: tải lại trạng thái (onAuthLost)', async () => {
    const status = setup(OUT) && vi.mocked(apiClient.ts24.status);
    vi.spyOn(apiClient.ts24, 'login').mockRejectedValue(new ApiError('AUTH', 401, 'Phiên đăng nhập hết hạn'));
    fireEvent.change(await screen.findByLabelText('Mật khẩu TS24'), { target: { value: 'secret-pw' } });
    const before = status.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    await waitFor(() => expect(status.mock.calls.length).toBeGreaterThan(before));
  });

  it('không kết nối được TS24', async () => {
    setup({ ...OUT, reachable: false });
    expect(await screen.findByText('Không kết nối được TS24')).toBeInTheDocument();
  });
  it('mặc định tab Ticket; initialTab=email mở Email thông báo', async () => {
    const { unmount } = setup(IN);
    expect(await screen.findByRole('tablist')).toBeInTheDocument();
    expect(tab('Ticket')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
    unmount();
    setup(IN, { initialTab: 'email' });
    await screen.findByRole('tablist');
    expect(tab('Email thông báo')).toHaveAttribute('aria-selected', 'true');
  });

  it('ArrowRight/ArrowLeft đổi tab và cập nhật ?tab=', async () => {
    setup(IN);
    await screen.findByRole('tablist');
    fireEvent.keyDown(tab('Ticket'), { key: 'ArrowRight' });
    expect(tab('Email thông báo')).toHaveAttribute('aria-selected', 'true');
    expect(nav.replace).toHaveBeenCalledWith('?tab=email');
    fireEvent.keyDown(tab('Email thông báo'), { key: 'ArrowLeft' });
    expect(tab('Ticket')).toHaveAttribute('aria-selected', 'true');
  });

  it('đang sửa mà đổi tab: hỏi; Hủy giữ nguyên tab và giá trị; Bỏ thay đổi thì đổi', async () => {
    setup(IN);
    await screen.findByRole('tablist');
    fireEvent.change(abbrev(), { target: { value: 'zz' } });
    fireEvent.click(tab('Email thông báo'));
    expect(within(dialog()).getByText('Bỏ thay đổi chưa lưu?')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Hủy' }));
    expect(tab('Ticket')).toHaveAttribute('aria-selected', 'true');
    expect(abbrev()).toHaveValue('ZZ');
    fireEvent.click(tab('Email thông báo'));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Bỏ thay đổi' }));
    expect(tab('Email thông báo')).toHaveAttribute('aria-selected', 'true');
  });

  it('chưa sửa thì đổi tab không hỏi', async () => {
    setup(IN);
    await screen.findByRole('tablist');
    fireEvent.click(tab('Email thông báo'));
    expect(tab('Email thông báo')).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('Bỏ thay đổi chưa lưu?')).toBeNull();
  });

  it('đang sửa mà bấm link nội bộ: hỏi trước khi rời trang', async () => {
    setup(IN);
    await screen.findByRole('tablist');
    document.body.insertAdjacentHTML('beforeend', '<a id="out" href="/kpi">KPI</a>');
    fireEvent.click(document.getElementById('out')!);
    expect(screen.queryByText('Bỏ thay đổi chưa lưu?')).toBeNull();
    fireEvent.change(abbrev(), { target: { value: 'zz' } });
    fireEvent.click(document.getElementById('out')!);
    expect(nav.push).not.toHaveBeenCalled();
    expect(within(dialog()).getByText('Bỏ thay đổi chưa lưu?')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Rời trang' }));
    expect(nav.push).toHaveBeenCalledWith('/kpi');
  });

  it('Lưu: ConfirmDialog rồi saveTemplate, báo Đã lưu Template Ticket', async () => {
    const { value } = setup(IN);
    const save = vi.spyOn(apiClient.ts24, 'saveTemplate').mockResolvedValue({ ...saved, abbrev: 'ZZ', manual: ['abbrev'] });
    fireEvent.change(await screen.findByLabelText('Tên viết tắt'), { target: { value: 'zz' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu template' }));
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu template' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('ticket', expect.objectContaining({ abbrev: 'ZZ' })));
    await waitFor(() => expect(value.setNotice).toHaveBeenCalledWith('Đã lưu Template Ticket'));
    expect(abbrev()).toHaveValue('ZZ');
  });

  it('Hủy trả giá trị đã lưu, không hỏi', async () => {
    setup(IN);
    fireEvent.change(await screen.findByLabelText('Tên viết tắt'), { target: { value: 'zz' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(abbrev()).toHaveValue('MINH');
    expect(screen.queryByText('Bỏ thay đổi chưa lưu?')).toBeNull();
  });
});

describe('Ts24SettingsScreen: Thử lại', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('tải trạng thái lỗi', async () => {
    vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(SETTINGS);
    vi.spyOn(apiClient.ts24, 'status').mockRejectedValueOnce(LOAD_FAIL).mockResolvedValue(IN);
    renderWithUser(<Screen />, ME);
    await expectRetry(() => screen.findByText('Template của tôi'));
  });

  it('tải Template lỗi', async () => {
    vi.spyOn(apiClient.ts24, 'status').mockResolvedValue(IN);
    vi.spyOn(apiClient.ts24, 'settings').mockRejectedValueOnce(LOAD_FAIL).mockResolvedValue(SETTINGS);
    renderWithUser(<Screen />, ME);
    await expectRetry(() => screen.findByText('Template của tôi'));
  });
});
