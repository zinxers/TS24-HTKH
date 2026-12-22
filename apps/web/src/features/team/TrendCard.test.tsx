import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../lib/api-client';
import { trend } from './fixtures.test-utils';
import { TrendCard } from './TrendCard';
import { LOAD_FAIL, expectRetry } from '../../test/retry';

let spy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.restoreAllMocks();
  spy = vi.spyOn(apiClient.kpi, 'trend').mockImplementation(async (_t: string, unit: 'week' | 'month') =>
    unit === 'week' ? trend('week', [10, 5]) : trend('month', [0, 0, 0, 0, 4, 8]),
  );
});

describe('TrendCard', () => {
  it('12 tuần: nhãn T<tuần TS24>, kỳ đang chạy mờ, có số ticket trên cột', async () => {
    render(<TrendCard team="t1" title="Xu hướng" />);
    const chart = await screen.findByRole('list', { name: 'Ticket 12 tuần TS24 gần nhất' });
    const cols = within(chart).getAllByRole('listitem');
    expect(cols.map((c) => c.textContent)).toEqual(['10T35', '5T36']);
    expect(cols[1]).toHaveClass('running');
    expect(cols[0]).not.toHaveClass('running');
    expect(screen.queryByText(/Rê chuột/)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Xu hướng 12 tuần gần nhất, không theo kỳ đang chọn' })).toBeInTheDocument();
    expect(screen.getByText('Cột mờ là tuần đang chạy, chưa đủ ngày.')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith('t1', 'week');
  });

  it('6 tháng: nhãn T<tháng>; đổi đơn vị gọi lại API', async () => {
    render(<TrendCard team="all" title="Xu hướng cả phòng" />);
    await screen.findByRole('list', { name: 'Ticket 12 tuần TS24 gần nhất' });
    fireEvent.click(screen.getByRole('button', { name: '6 tháng' }));
    const chart = await screen.findByRole('list', { name: 'Ticket 6 tháng TS24 gần nhất' });
    await waitFor(() => expect(within(chart).getAllByRole('listitem').map((c) => c.textContent)).toEqual(['0T6', '0T7', '0T8', '0T9', '4T10', '8T11']));
    expect(spy).toHaveBeenLastCalledWith('all', 'month');
    expect(screen.getByRole('heading', { name: 'Xu hướng cả phòng 6 tháng gần nhất, không theo kỳ đang chọn' })).toBeInTheDocument();
    expect(screen.getByText('Cột mờ là tháng đang chạy, chưa đủ ngày.')).toBeInTheDocument();
  });

  it('Xem bảng số: có ticket và tiền từng kỳ', async () => {
    render(<TrendCard team="t1" title="Xu hướng" />);
    fireEvent.click(await screen.findByText('Xem bảng số'));
    const rows = within(screen.getByRole('table', { name: 'Số liệu 12 tuần TS24 gần nhất' })).getAllByRole('row');
    expect(rows.map((r) => [...r.children].map((c) => c.textContent))).toEqual([
      ['Tuần', 'Ticket', 'Tiền'],
      ['T35', '10', '10.000 đ'],
      ['T36 (đang chạy)', '5', '5.000 đ'],
    ]);
  });

  it('không có ticket nào hiện "Chưa có dữ liệu"', async () => {
    spy.mockResolvedValue(trend('week', [0, 0]));
    render(<TrendCard team="t1" title="Xu hướng" />);
    expect(await screen.findByText('Chưa có dữ liệu')).toBeInTheDocument();
  });
});

it('tải lỗi: Thử lại hiện biểu đồ', async () => {
  spy.mockRejectedValueOnce(LOAD_FAIL);
  render(<TrendCard team="t1" title="Xu hướng" />);
  await expectRetry(() => screen.findByRole('list', { name: 'Ticket 12 tuần TS24 gần nhất' }));
});
