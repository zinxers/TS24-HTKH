import type { Reconcile } from '@ts24-htkh/shared';
import { RECONCILE_KENH } from '@ts24-htkh/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { ReconcilePanel } from './ReconcilePanel';
import { LOAD_FAIL, expectRetry } from '../../test/retry';

const counts = (n: number) => Object.fromEntries(RECONCILE_KENH.map((k) => [k, n])) as Reconcile['totals']['counts'];
const base: Reconcile = {
  range: { from: '2026-10-16', to: '2026-11-15' } as never,
  title: 'HTKH - ĐỐI SOÁT KPI',
  fileName: 'HTKH - Đối soát KPI 16.10.2026-15.11.2026.xlsx',
  kenh: RECONCILE_KENH,
  rates: RECONCILE_KENH.map(() => 1000),
  teams: [
    {
      teamId: 't1',
      label: 'TEAM 1 (Thuế)',
      rows: [
        { userId: 'm', name: 'Quản Lý Một', manager: true, counts: counts(0), total: 0, money: 0 },
        { userId: 'u', name: 'Nhân Viên A', manager: false, counts: counts(0), total: 0, money: 0 },
      ],
    },
  ],
  totals: { counts: counts(2), total: 1234, money: 5678000 },
  rateChanged: true,
  flags: [
    {
      rule: 2,
      people: [{ userId: 'u', name: 'Nhân Viên A', team: 'TEAM 1' }],
      text: '22 dòng kênh giá cao',
      count: 22,
      money: 98000,
      items: [{ at: '2026-11-03T17:30:00.000Z', ticket: 'TICKET/1', kenh: 'Chăm sóc KH', name: 'Hỗ trợ' }],
      more: 5,
    },
  ],
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-25T03:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('ReconcilePanel', () => {
  it('hiện dòng Quản lý, TỔNG và cảnh báo đơn giá', async () => {
    const rec = vi.spyOn(apiClient.reports, 'reconcile').mockResolvedValue(base);
    render(<ReconcilePanel onUnauthorized={vi.fn()} />);
    const table = await screen.findByRole('table', { name: 'Đối soát KPI theo nhân viên' });
    expect(rec).toHaveBeenCalledWith({ from: '2026-10-16', to: '2026-11-15' });
    expect(within(table).getByText('Quản lý, không tính KPI')).toBeInTheDocument();
    expect(within(table).getByText('TỔNG')).toBeInTheDocument();
    expect(screen.getByText('Đơn giá đổi trong khoảng này.')).toBeInTheDocument();
    expect(screen.getByText('Cần xem lại')).toBeInTheDocument();
    expect(screen.getByText('QT2 · Lô lớn kênh giá cao')).toBeInTheDocument();
    expect(screen.getByText('và 5 dòng nữa')).toBeInTheDocument();
    expect(screen.getByText(/^00:30 04\/11\/2026 · TICKET\/1/)).toBeInTheDocument();
  });

  it('cờ QT5 hiện nhãn ticket ghi lặp cùng kênh', async () => {
    vi.spyOn(apiClient.reports, 'reconcile').mockResolvedValue({ ...base, flags: [{ ...base.flags[0]!, rule: 5 }] });
    render(<ReconcilePanel onUnauthorized={vi.fn()} />);
    expect(await screen.findByText('QT5 · Một ticket ghi lặp cùng kênh')).toBeInTheDocument();
  });

  it('không có cờ hiện câu Không có trường hợp…', async () => {
    vi.spyOn(apiClient.reports, 'reconcile').mockResolvedValue({ ...base, flags: [], rateChanged: false });
    render(<ReconcilePanel onUnauthorized={vi.fn()} />);
    expect(await screen.findByText('Không có trường hợp cần xem lại trong khoảng này')).toBeInTheDocument();
    expect(screen.queryByText('Đơn giá đổi trong khoảng này.')).not.toBeInTheDocument();
  });

  it('ô Nhân viên có ticket: bỏ Quản lý và người 0 ticket, tính Nhận thông tin, người ở hai team đếm một', async () => {
    const rowOf = (userId: string, c: Partial<Reconcile['totals']['counts']>, total: number, manager = false) => ({
      userId,
      name: userId,
      manager,
      counts: { ...counts(0), ...c },
      total,
      money: 0,
    });
    vi.spyOn(apiClient.reports, 'reconcile').mockResolvedValue({
      ...base,
      teams: [
        {
          teamId: 't1',
          label: 'TEAM 1',
          rows: [
            rowOf('m', { 'Chăm sóc KH': 3 }, 3, true),
            rowOf('a', {}, 0),
            rowOf('b', { 'PI Nhận thông tin': 1 }, 0),
            rowOf('c', { 'Chăm sóc KH': 1 }, 1),
          ],
        },
        { teamId: 't2', label: 'TEAM 2', rows: [rowOf('c', { 'Chăm sóc KH': 1 }, 1)] },
      ],
    });
    render(<ReconcilePanel onUnauthorized={vi.fn()} />);
    await screen.findByRole('table');
    expect(screen.queryByText('Nhân viên có dòng')).not.toBeInTheDocument();
    expect(screen.getByText('Nhân viên có ticket').closest('.stat')?.querySelector('.v')).toHaveTextContent(/^2$/);
  });

  it('đổi kỳ gọi lại API với from/to mới', async () => {
    const rec = vi.spyOn(apiClient.reports, 'reconcile').mockResolvedValue(base);
    render(<ReconcilePanel onUnauthorized={vi.fn()} />);
    await screen.findByRole('table');
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-11-10' } });
    await waitFor(() => expect(rec).toHaveBeenLastCalledWith({ from: '2026-10-16', to: '2026-11-10' }));
  });

  it('đổi kỳ: không hiện bảng kỳ cũ cho tới khi có dữ liệu mới', async () => {
    const rec = vi.spyOn(apiClient.reports, 'reconcile').mockResolvedValueOnce(base);
    render(<ReconcilePanel onUnauthorized={vi.fn()} />);
    await screen.findByRole('table');
    rec.mockReturnValueOnce(new Promise(() => {}));
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-11-10' } });
    await waitFor(() => expect(screen.queryByRole('table')).not.toBeInTheDocument());
    expect(screen.queryByText('Tải file xlsx')).not.toBeInTheDocument();
  });

  it('bấm Tải file gọi reconcileFile', async () => {
    vi.spyOn(apiClient.reports, 'reconcile').mockResolvedValue(base);
    const file = vi.spyOn(apiClient.reports, 'reconcileFile').mockResolvedValue({ blob: new Blob(['x']), fileName: base.fileName });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<ReconcilePanel onUnauthorized={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tải file xlsx' }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(file).toHaveBeenCalledWith({ from: '2026-10-16', to: '2026-11-15' });
  });

  describe('file đang tải', () => {
    type File = Awaited<ReturnType<typeof apiClient.reports.reconcileFile>>;
    let resolve: (f: File) => void;
    let reject: (e: unknown) => void;
    let click: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      vi.spyOn(apiClient.reports, 'reconcile').mockResolvedValue(base);
      vi.spyOn(apiClient.reports, 'reconcileFile').mockReturnValue(
        new Promise<File>((res, rej) => {
          resolve = res;
          reject = rej;
        }),
      );
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();
      click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    });

    it('rời tab rồi mới tải xong: không lưu file', async () => {
      const { unmount } = render(<ReconcilePanel onUnauthorized={vi.fn()} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Tải file xlsx' }));
      unmount();
      await act(async () => resolve({ blob: new Blob(['x']), fileName: base.fileName }));
      expect(click).not.toHaveBeenCalled();
    });

    it('rời tab rồi mới hết phiên: vẫn gọi onUnauthorized một lần', async () => {
      const onUnauthorized = vi.fn();
      const { unmount } = render(<ReconcilePanel onUnauthorized={onUnauthorized} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Tải file xlsx' }));
      unmount();
      await act(async () => reject(new ApiError('AUTH', 401, 'Hết phiên')));
      expect(onUnauthorized).toHaveBeenCalledTimes(1);
    });

    it('rời tab rồi mới lỗi khác 401: không gọi onUnauthorized, không lưu file', async () => {
      const onUnauthorized = vi.fn();
      const { unmount } = render(<ReconcilePanel onUnauthorized={onUnauthorized} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Tải file xlsx' }));
      unmount();
      await act(async () => reject(new ApiError('INTERNAL', 500, 'Lỗi hệ thống')));
      expect(onUnauthorized).not.toHaveBeenCalled();
      expect(click).not.toHaveBeenCalled();
    });

    it('StrictMode, còn ở tab: vẫn lưu file', async () => {
      render(
        <StrictMode>
          <ReconcilePanel onUnauthorized={vi.fn()} />
        </StrictMode>,
      );
      fireEvent.click(await screen.findByRole('button', { name: 'Tải file xlsx' }));
      await act(async () => resolve({ blob: new Blob(['x']), fileName: base.fileName }));
      expect(click).toHaveBeenCalledTimes(1);
    });
  });

  it('lỗi API hiện role=alert', async () => {
    vi.spyOn(apiClient.reports, 'reconcile').mockRejectedValue(new Error('x'));
    render(<ReconcilePanel onUnauthorized={vi.fn()} />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

it('tải lỗi: Thử lại tải lại đối soát; lỗi tải file không có Thử lại', async () => {
  vi.spyOn(apiClient.reports, 'reconcile').mockRejectedValueOnce(LOAD_FAIL).mockResolvedValue(base);
  vi.spyOn(apiClient.reports, 'reconcileFile').mockRejectedValue(new ApiError('INTERNAL', 500, 'Lỗi file'));
  render(<ReconcilePanel onUnauthorized={vi.fn()} />);
  await expectRetry(() => screen.findByRole('table', { name: 'Đối soát KPI theo nhân viên' }));
  fireEvent.click(screen.getByRole('button', { name: 'Tải file xlsx' }));
  expect(await screen.findByText('Lỗi file')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
});
