import { act, renderHook, waitFor } from '@testing-library/react';
import type { CurrentUser, IsoDate, MyKpi } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { overview, trend } from '../team/fixtures.test-utils';
import { useHomeStats } from './useHomeStats';

const TODAY = '2026-11-28' as IsoDate;
const USER: CurrentUser = { id: 'u1', email: 'a@example.com', fullName: 'A', role: 'staff', teamId: 't1', avatarKey: null };
const MINE = { lines: [], tongSoLuong: 5, tongTien: 1000, byPhanLoai: {}, byDay: [], items: [] } as unknown as MyKpi;

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(apiClient.kpi, 'mine').mockResolvedValue(MINE);
  vi.spyOn(apiClient.kpi, 'trend').mockImplementation(async (_t, unit) => trend(unit, [1, 2, 3]));
  vi.spyOn(apiClient.kpi, 'overview').mockResolvedValue(overview());
});

const run = async (user: CurrentUser) => {
  const { result } = renderHook(() => useHomeStats(user, TODAY));
  await waitFor(() => expect(result.current.cards ?? result.current.error).not.toBeNull());
  return result.current;
};
const keys = (r: { cards: { key: string }[] | null }) => r.cards?.map((c) => c.key);

describe('useHomeStats', () => {
  it('nhân viên: chỉ gọi mine cho kỳ tháng đang chạy', async () => {
    const r = await run(USER);
    expect(apiClient.kpi.mine).toHaveBeenCalledTimes(1);
    expect(apiClient.kpi.mine).toHaveBeenCalledWith({ from: '2026-11-16', to: '2026-12-15' });
    expect(apiClient.kpi.trend).not.toHaveBeenCalled();
    expect(apiClient.kpi.overview).not.toHaveBeenCalled();
    expect(keys(r)).toEqual(['mine-month', 'mine-today', 'mine-money']);
  });

  it('quản lý có team: trend team mình theo tuần + mine, không gọi overview', async () => {
    const r = await run({ ...USER, role: 'manager' });
    expect(apiClient.kpi.trend).toHaveBeenCalledWith('t1', 'week');
    expect(apiClient.kpi.overview).not.toHaveBeenCalled();
    expect(keys(r)).toEqual(['team-week', 'team-money', 'mine-month']);
  });

  it('quản lý chưa có team: không gọi trend, chỉ thẻ cá nhân', async () => {
    const r = await run({ ...USER, role: 'manager', teamId: null });
    expect(apiClient.kpi.trend).not.toHaveBeenCalled();
    expect(keys(r)).toEqual(['mine-month', 'mine-today', 'mine-money']);
  });

  it('trưởng phòng: trend cả phòng tuần + tháng và overview', async () => {
    const r = await run({ ...USER, role: 'head', teamId: null });
    expect(apiClient.kpi.trend).toHaveBeenCalledWith('all', 'week');
    expect(apiClient.kpi.trend).toHaveBeenCalledWith('all', 'month');
    expect(apiClient.kpi.overview).toHaveBeenCalledTimes(1);
    expect(apiClient.kpi.mine).not.toHaveBeenCalled();
    expect(keys(r)).toEqual(['dept-week', 'dept-month', 'dept-money', 'dept-people']);
  });

  it('lỗi API: trả thông báo, không có thẻ', async () => {
    vi.mocked(apiClient.kpi.mine).mockRejectedValue(new ApiError('FORBIDDEN', 403, 'Không có quyền'));
    const r = await run(USER);
    expect(r).toMatchObject({ cards: null, error: 'Không có quyền' });
  });

  it('đổi người dùng khi yêu cầu cũ chưa xong: bỏ kết quả cũ', async () => {
    let finishOld!: (m: MyKpi) => void;
    vi.mocked(apiClient.kpi.mine).mockReturnValueOnce(new Promise((r) => (finishOld = r)));
    const { result, rerender } = renderHook(({ user }) => useHomeStats(user, TODAY), { initialProps: { user: USER } });
    rerender({ user: { ...USER, role: 'head', teamId: null } });
    await waitFor(() => expect(result.current.cards).toHaveLength(4));
    await act(async () => finishOld(MINE));
    expect(keys(result.current)?.[0]).toBe('dept-week');
  });
});
