import { TS24_LOG_NOTE_DEFAULT, type CurrentUser, type Ts24Settings, type Ts24Status, type Ts24TicketTemplate } from '@ts24-htkh/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { Ts24SettingsScreen } from './Ts24SettingsScreen';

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
  auto: { abbrev: 'MINH', emailTicketType: P(9, 'Email HT (1500)'), team: P(3, 'Hỗ trợ kỹ thuật') },
  templates: { ticket: saved, email: null },
  ticketTypes: [P(1, 'Hỗ trợ')],
  tags: [P(2, 'Hỗ trợ sử dụng')],
};

function setup(status: Ts24Status) {
  vi.spyOn(apiClient.ts24, 'status').mockResolvedValue(status);
  vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(SETTINGS);
  return renderWithUser(<Ts24SettingsScreen />, ME);
}
const dialog = () => screen.getAllByRole('dialog', { hidden: true }).at(-1)!;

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

  it('đổi Team tay rồi Lưu gửi manual chứa team', async () => {
    setup(IN);
    vi.spyOn(apiClient.ts24, 'search').mockResolvedValue([P(7, 'Team Khác')]);
    const save = vi.spyOn(apiClient.ts24, 'saveTemplate').mockResolvedValue(saved);
    const team = await screen.findByLabelText('Team *');
    fireEvent.change(team, { target: { value: 'Kh' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Team Khác' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const [kind, body] = save.mock.calls[0]!;
    expect(kind).toBe('ticket');
    expect(body.manual).toContain('team');
    expect(body.team).toEqual(P(7, 'Team Khác'));
  });

  it('Dùng mẫu log note chuẩn điền đúng hằng số, chưa lưu', async () => {
    setup(IN);
    const save = vi.spyOn(apiClient.ts24, 'saveTemplate');
    fireEvent.click(await screen.findByRole('button', { name: 'Dùng mẫu log note chuẩn' }));
    expect(screen.getByLabelText('Mẫu log note')).toHaveValue(TS24_LOG_NOTE_DEFAULT);
    expect(save).not.toHaveBeenCalled();
  });

  it('Lưu bị API từ chối thì hiện lỗi', async () => {
    setup(IN);
    vi.spyOn(apiClient.ts24, 'saveTemplate').mockRejectedValue(new ApiError('VALIDATION', 400, 'Vui lòng chọn Ticket Type, Tags và Team'));
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Vui lòng chọn Ticket Type, Tags và Team');
  });

  it('TS24_AUTH khi lưu: tải lại trạng thái, về form đăng nhập', async () => {
    const status = vi.spyOn(apiClient.ts24, 'status').mockResolvedValue(IN);
    vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(SETTINGS);
    renderWithUser(<Ts24SettingsScreen />, ME);
    vi.spyOn(apiClient.ts24, 'saveTemplate').mockRejectedValue(new ApiError('TS24_AUTH', 401, 'Phiên TS24 đã hết hạn, vui lòng đăng nhập lại'));
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu' }));
    status.mockResolvedValue(OUT);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByLabelText('Mật khẩu TS24')).toBeInTheDocument();
  });

  it('không kết nối được TS24', async () => {
    setup({ ...OUT, reachable: false });
    expect(await screen.findByText('Không kết nối được TS24')).toBeInTheDocument();
  });
});
