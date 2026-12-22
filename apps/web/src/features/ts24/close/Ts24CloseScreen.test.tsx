import type { CurrentUser, Ts24Mine, Ts24MineTicket } from '@ts24-htkh/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../../lib/api-client';
import { renderWithUser } from '../../../test/render-with-user';
import { vnStamp } from './CloseList';
import { Ts24CloseScreen } from './Ts24CloseScreen';
import { LOAD_FAIL, expectRetry } from '../../../test/retry';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const ME: CurrentUser = { id: 'u1', email: 'minh@ts24.vn', fullName: 'Nguyễn Minh', role: 'staff', teamId: null, avatarKey: null };
const DRAFT_KEY = 'ts24-htkh:kpi-draft:u1';
const DRAFT = { kenh1: 'Chat Nhận thông tin', kenh2: 'Chat Hoàn Thành', phanLoai: 'Hỗ trợ', count: 2 as const };
const dialog = () => screen.getAllByRole('dialog', { hidden: true }).at(-1)!;

const ticket = (id: number, over: Partial<Ts24MineTicket> = {}): Ts24MineTicket => ({
  odooId: id, name: `TICKET/${id}`, title: `Tiêu đề ${id}`, noiDung: `Nội dung ${id}`, draft: DRAFT, status: 'created',
  createdAt: '2026-12-08T02:30:00.000Z', closedAt: null, stage: 'Mới', ...over,
});
const many = (n: number) => Array.from({ length: n }, (_, i) => ticket(i + 1));
const setup = (mine: Ts24Mine) => {
  const spy = vi.spyOn(apiClient.ts24, 'mine').mockResolvedValue(mine);
  renderWithUser(<Ts24CloseScreen />, ME);
  return spy;
};
const authError = () => new ApiError('TS24_AUTH', 401, 'Hết phiên TS24');
const closeAll = async (n: number) => {
  fireEvent.click(await screen.findByRole('button', { name: `Đóng ${n} ticket` }));
  fireEvent.click(within(dialog()).getByRole('button', { name: 'Đóng ticket' }));
};

describe('Ts24CloseScreen', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('đồng bộ khi mở, tích sẵn đúng stage Mới, hiện nhãn stage và đã đóng trên TS24', async () => {
    const spy = setup({
      items: [ticket(1), ticket(2, { stage: 'Đang xử lý' }), ticket(3, { stage: '' }), ticket(4, { stage: null })],
      synced: ['TICKET/9'],
    });
    expect(await screen.findByText('Đã đóng trên TS24: TICKET/9')).toHaveAttribute('role', 'status');
    expect(spy).toHaveBeenCalledWith(true);
    expect(screen.getByRole('checkbox', { name: /TICKET\/1 / })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /TICKET\/2 / })).not.toBeChecked();
    expect(screen.getByText('không thấy trên TS24')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đóng 1 ticket' })).toBeEnabled();
  });

  it('đồng bộ có ticket đã đóng trên TS24: báo thanh trên làm mới số ticket', async () => {
    const changed = vi.fn();
    window.addEventListener('ts24:tickets-changed', changed);
    try {
      setup({ items: [ticket(1)], synced: ['TICKET/9'] });
      await screen.findByText('Đã đóng trên TS24: TICKET/9');
      expect(changed).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('ts24:tickets-changed', changed);
    }
  });

  it('vnStamp: nửa đêm giờ Việt Nam là 00, không phải 24', () => {
    expect(vnStamp('2026-12-08T17:05:00.000Z')).toBe('09/12 00:05');
  });

  it('chưa đăng nhập TS24 thì đọc không đồng bộ, không tự mở hộp đăng nhập', async () => {
    const spy = vi.spyOn(apiClient.ts24, 'mine').mockRejectedValueOnce(authError()).mockResolvedValue({ items: [ticket(1)], synced: [] });
    renderWithUser(<Ts24CloseScreen />, ME);
    expect(await screen.findByText(/TICKET\/1 /)).toBeInTheDocument();
    expect(spy).toHaveBeenNthCalledWith(2, false);
    expect(screen.queryByText('Đăng nhập TS24')).toBeNull();
  });

  it('danh sách trống và mục đã đóng 7 ngày', async () => {
    setup({ items: [ticket(5, { status: 'closed', stage: 'Đã đóng', closedAt: '2026-12-09T03:00:00.000Z' })], synced: [] });
    expect(await screen.findByText('Không có ticket nào chưa đóng.')).toBeInTheDocument();
    expect(screen.getByText(/TICKET\/5 · Nội dung 5 · đóng 09\/12 10:00/)).toBeInTheDocument();
  });

  it('ConfirmDialog liệt kê mã, đóng thì báo ✓ và tổng kết, phát ts24:tickets-changed', async () => {
    setup({ items: [ticket(1), ticket(2)], synced: [] });
    const close = vi.spyOn(apiClient.ts24, 'closeTickets').mockResolvedValue({ closed: [1, 2], names: {} });
    const changed = vi.fn();
    window.addEventListener('ts24:tickets-changed', changed);
    fireEvent.click(await screen.findByRole('button', { name: 'Đóng 2 ticket' }));
    expect(within(dialog()).getByText(/TICKET\/1, TICKET\/2/)).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Đóng ticket' }));
    await waitFor(() => expect(screen.getAllByText('✓ Đã đóng')).toHaveLength(2));
    expect(close).toHaveBeenCalledWith([1, 2]);
    expect(screen.getByText('Đã đóng 2 ticket; lỗi 0 ticket.')).toBeInTheDocument();
    expect(changed).toHaveBeenCalled();
    window.removeEventListener('ts24:tickets-changed', changed);
  });

  it('id không có trong closed hoặc lỗi gọi thì ✗ <lỗi>, đếm vào lỗi', async () => {
    setup({ items: [ticket(1), ticket(2)], synced: [] });
    vi.spyOn(apiClient.ts24, 'closeTickets').mockResolvedValue({ closed: [1], names: {} });
    await closeAll(2);
    expect(await screen.findByText('Đã đóng 1 ticket; lỗi 1 ticket.')).toBeInTheDocument();
    expect(screen.getByText(/^✗ /)).toBeInTheDocument();
  });

  it('60 ticket gọi close 2 lần: 50 rồi 10', async () => {
    setup({ items: many(60), synced: [] });
    const close = vi.spyOn(apiClient.ts24, 'closeTickets').mockImplementation(async (ids) => ({ closed: ids, names: {} }));
    await closeAll(60);
    expect(await screen.findByText('Đã đóng 60 ticket; lỗi 0 ticket.')).toBeInTheDocument();
    expect(close.mock.calls.map((c) => c[0].length)).toEqual([50, 10]);
  });

  it('TS24_AUTH giữa lô: đăng nhập xong chỉ gửi lại id chưa đóng, không đóng hai lần', async () => {
    setup({ items: many(60), synced: [] });
    const close = vi
      .spyOn(apiClient.ts24, 'closeTickets')
      .mockImplementationOnce(async (ids) => ({ closed: ids, names: {} }))
      .mockRejectedValueOnce(authError())
      .mockImplementation(async (ids) => ({ closed: ids, names: {} }));
    vi.spyOn(apiClient.ts24, 'login').mockResolvedValue({ reachable: true, latencyMs: 1, loggedIn: true } as never);
    await closeAll(60);
    fireEvent.change(await screen.findByLabelText('Mật khẩu TS24'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Đã đóng 60 ticket; lỗi 0 ticket.')).toBeInTheDocument();
    const ok = close.mock.calls.map((c) => c[0]);
    expect(ok).toHaveLength(3);
    expect(ok[2]).toEqual(ok[1]);
    expect(ok[1]).toEqual(Array.from({ length: 10 }, (_, i) => 51 + i));
  });

  it('hủy đăng nhập thì dừng, dòng còn lại về chờ', async () => {
    setup({ items: many(60), synced: [] });
    const close = vi
      .spyOn(apiClient.ts24, 'closeTickets')
      .mockImplementationOnce(async (ids) => ({ closed: ids, names: {} }))
      .mockRejectedValueOnce(authError());
    await closeAll(60);
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy' }));
    expect(await screen.findByText('Đã đóng 50 ticket; lỗi 0 ticket.')).toBeInTheDocument();
    expect(close).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText('✓ Đã đóng')).toHaveLength(50);
    expect(screen.getByRole('button', { name: 'Đóng 10 ticket' })).toBeEnabled();
  });

  it('Thêm lại dòng nháp thêm 2 dòng vào Báo cáo, không hỏi xác nhận', async () => {
    setup({ items: [ticket(1)], synced: [] });
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm lại dòng nháp' }));
    expect(await screen.findByText('Đã thêm lại 2 dòng nháp của TICKET/1 vào Báo cáo')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY)!)).toMatchObject([
      { ticket: 'TICKET/1', kenh: 'Chat Nhận thông tin', noiDung: 'Nội dung 1' },
      { ticket: 'TICKET/1', kenh: 'Chat Hoàn Thành' },
    ]);
  });

  it('ticket cũ không có draft: nút tắt có title, hiện title thay nội dung', async () => {
    setup({ items: [ticket(1, { draft: null, noiDung: '' })], synced: [] });
    const btn = await screen.findByRole('button', { name: 'Thêm lại dòng nháp' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('title', 'Ticket tạo trước khi có tính năng này');
    expect(screen.getByText(/TICKET\/1 · Tiêu đề 1/)).toBeInTheDocument();
  });
});

it('tải lỗi: Thử lại tải lại danh sách; lúc lỗi không ghi "Không có ticket nào"', async () => {
  vi.restoreAllMocks();
  vi.spyOn(apiClient.ts24, 'mine').mockRejectedValueOnce(LOAD_FAIL).mockResolvedValue({ items: [ticket(1)], synced: [] });
  renderWithUser(<Ts24CloseScreen />, ME);
  await screen.findByText('Lỗi tải giả');
  expect(screen.queryByText('Không có ticket nào chưa đóng.')).toBeNull();
  await expectRetry(() => screen.findByRole('checkbox', { name: /TICKET\/1 / }));
});
