import type { CurrentUser, Kenh, MyKpi } from '@ts24-htkh/shared';
import { KENH, KENH_GROUPS, runningMonthPeriod } from '@ts24-htkh/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { saveBlob } from '../reports/saveBlob';
import { MyKpiScreen } from './MyKpiScreen';
import { LOAD_FAIL, expectRetry } from '../../test/retry';

vi.mock('../reports/saveBlob', () => ({ saveBlob: vi.fn().mockResolvedValue(undefined) }));

const USER: CurrentUser = { id: 'u1', email: 'a@example.com', fullName: 'Nhân Viên A', role: 'staff', teamId: 't1', avatarKey: null };
const TODAY = '2026-11-19';

const kpi = (): MyKpi => ({
  lines: KENH.map((kenh: Kenh) => ({
    kenh,
    soLuong: kenh === 'Email Hoàn Thành' ? 12 : 1,
    donGia: kenh === 'Email Hoàn Thành' ? null : 1000,
    thanhTien: kenh === 'Email Hoàn Thành' ? 19200 : 1000,
  })),
  tongSoLuong: 22,
  tongTien: 29200,
  byPhanLoai: { 'Hỗ trợ sử dụng': 22, 'Cấu hình phần mềm': 0, 'Lỗi hệ thống, lỗi tích hợp': 0 },
  byDay: [],
  items: [
    { createdAt: '2026-11-15T16:30:00.000Z', ticket: 'TICKET/48102', kenh: 'Email Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'In lại hóa đơn', amount: 1800 },
  ],
});

let mine: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-19T05:00:00Z'));
  vi.spyOn(apiClient.teams, 'list').mockResolvedValue([{ id: 't1', name: 'Team Hỗ trợ 1A', shortName: 'T1A' }]);
  mine = vi.spyOn(apiClient.kpi, 'mine').mockResolvedValue(kpi());
});
afterEach(() => vi.useRealTimers());

describe('MyKpiScreen', () => {
  it('khung chờ khi chưa có dữ liệu, biến mất khi lỗi', async () => {
    mine.mockRejectedValue(new ApiError('INTERNAL', 500, 'Lỗi hệ thống'));
    renderWithUser(<MyKpiScreen />, USER);
    expect(screen.getByRole('status', { name: 'Đang tải' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole('status', { name: 'Đang tải' })).not.toBeInTheDocument());
    expect(screen.getByRole('alert')).toHaveTextContent('Lỗi hệ thống');
  });

  it('chọn "Tháng này" gọi mine với runningMonthPeriod(hôm nay VN)', async () => {
    const p = runningMonthPeriod(TODAY as never);
    renderWithUser(<MyKpiScreen />, USER);
    await screen.findByText('Team Hỗ trợ 1A');
    fireEvent.click(screen.getByRole('button', { name: 'Tuần trước' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tuần trước' })).toHaveAttribute('aria-pressed', 'true'));
    fireEvent.click(screen.getByRole('button', { name: 'Tháng này' }));
    await waitFor(() => expect(mine).toHaveBeenLastCalledWith({ from: p.start, to: p.end }));
    expect(screen.getByRole('button', { name: 'Tháng này' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('nhập tay ngày thì chip bỏ chọn', async () => {
    renderWithUser(<MyKpiScreen />, USER);
    await screen.findByText('Team Hỗ trợ 1A');
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-10-01' } });
    await waitFor(() => expect(mine).toHaveBeenLastCalledWith(expect.objectContaining({ from: '2026-10-01' })));
    expect(screen.getByRole('button', { name: 'Tháng này' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('bảng 6 nhóm / 11 kênh; donGia null hiện "Nhiều mức"; ô tổng; ngày theo giờ VN', async () => {
    renderWithUser(<MyKpiScreen />, USER);
    const table = await screen.findByRole('table', { name: 'Tổng hợp theo kênh' });
    for (const g of KENH_GROUPS) expect(within(table).getByRole('rowheader', { name: g.name })).toBeInTheDocument();
    for (const k of KENH) expect(within(table).getByRole('cell', { name: k })).toBeInTheDocument();
    expect(within(table).getAllByText('Nhiều mức')).toHaveLength(1);
    expect(screen.getByText('29.200 đ')).toBeInTheDocument();
    expect(screen.getByText('Tổng số lượng')).toBeInTheDocument();
    expect(screen.getByText('TICKET/48102')).toBeInTheDocument();
    // 16:30Z = 23:30 giờ VN, vẫn là ngày 15.
    expect(screen.getByText('15/11/2026')).toBeInTheDocument();
  });

  it('không có cảnh báo key trùng trong console', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderWithUser(<MyKpiScreen />, USER);
    await screen.findByRole('table', { name: 'Tổng hợp theo kênh' });
    expect(err.mock.calls.filter((c) => String(c[0]).includes('same key'))).toEqual([]);
  });

  it('lỗi từ API hiện message', async () => {
    mine.mockRejectedValue(new ApiError('VALIDATION', 400, 'Khoảng ngày tối đa 400 ngày'));
    renderWithUser(<MyKpiScreen />, USER);
    expect(await screen.findByText('Khoảng ngày tối đa 400 ngày')).toBeInTheDocument();
  });

  it('Xuất Excel: gọi mineFile theo kỳ đang chọn, rồi saveBlob; đang chạy aria-busy + "Đang xuất…"', async () => {
    const p = runningMonthPeriod(TODAY as never);
    const blob = new Blob(['x']);
    let done!: (v: { blob: Blob; fileName: string }) => void;
    const file = vi.spyOn(apiClient.kpi, 'mineFile').mockReturnValue(new Promise((r) => (done = r)));
    renderWithUser(<MyKpiScreen />, USER);
    await screen.findByText('Team Hỗ trợ 1A');
    const btn = screen.getByRole('button', { name: 'Xuất Excel' });
    expect(btn).toHaveClass('btn', 'btn-primary');
    fireEvent.click(btn);
    expect(file).toHaveBeenCalledWith({ from: p.start, to: p.end });
    expect(await screen.findByRole('button', { name: 'Đang xuất…' })).toHaveAttribute('aria-busy', 'true');
    done({ blob, fileName: 'KPI-ca-nhan.xlsx' });
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(blob, 'KPI-ca-nhan.xlsx'));
    expect(await screen.findByRole('button', { name: 'Xuất Excel' })).not.toHaveAttribute('aria-busy', 'true');
  });

  it('Xuất Excel lỗi hiện banner-error', async () => {
    vi.spyOn(apiClient.kpi, 'mineFile').mockRejectedValue(new ApiError('INTERNAL', 500, 'Không xuất được'));
    renderWithUser(<MyKpiScreen />, USER);
    await screen.findByText('Team Hỗ trợ 1A');
    fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveClass('banner-error');
    expect(alert).toHaveTextContent('Không xuất được');
  });
});

it('tải lỗi: Thử lại tải lại KPI; lỗi xuất file không có Thử lại', async () => {
  mine.mockRejectedValueOnce(LOAD_FAIL);
  renderWithUser(<MyKpiScreen />, USER);
  await expectRetry(() => screen.findByText('TICKET/48102'));
  vi.spyOn(apiClient.kpi, 'mineFile').mockRejectedValue(new ApiError('INTERNAL', 500, 'Lỗi xuất'));
  fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel' }));
  expect(await screen.findByText('Lỗi xuất')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
});
