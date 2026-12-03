import type { FollowUp } from '@ts24-htkh/shared';
import { isoDate } from '@ts24-htkh/shared';
import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../lib/api-client';
import { FollowUpCard } from './FollowUpCard';

const RANGE = { start: isoDate('2026-11-16'), end: isoDate('2026-12-15') };
const data = (over: Partial<FollowUp> = {}): FollowUp => ({
  workdays: 19,
  todayMissing: [
    { userId: 'b', name: 'Nhân Viên 1B' },
    { userId: 'a', name: 'Nhân Viên 1A' },
  ],
  people: [
    {
      userId: 'b',
      name: 'Nhân Viên 1B',
      reported: 16,
      workdays: 19,
      missing: 3,
      last8: [true, true, false, true, false, true, false, false],
    },
    {
      userId: 'a',
      name: 'Nhân Viên 1A',
      reported: 18,
      workdays: 19,
      missing: 1,
      last8: [true, true, true, null, true, false, true, true],
    },
  ],
  ...over,
});

let spy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.restoreAllMocks();
  spy = vi.spyOn(apiClient.kpi, 'followUp').mockResolvedValue(data());
});

describe('FollowUpCard', () => {
  it('tóm tắt số ngày làm việc và người chưa gửi hôm nay; gọi API theo kỳ', async () => {
    render(<FollowUpCard teamId="t1" range={RANGE} />);
    expect(await screen.findByText(/19 ngày làm việc/)).toBeTruthy();
    expect(screen.getByText(/Hôm nay còn/).textContent).toBe(
      'Hôm nay còn 2 người chưa gửi: Nhân Viên 1B, Nhân Viên 1A',
    );
    expect(spy).toHaveBeenCalledWith('t1', { from: '2026-11-16', to: '2026-12-15' });
  });

  it('todayMissing null thì không có dòng hôm nay', async () => {
    spy.mockResolvedValue(data({ todayMissing: null }));
    render(<FollowUpCard teamId="t1" range={RANGE} />);
    await screen.findByText(/19 ngày làm việc/);
    expect(screen.queryByText(/Hôm nay/)).toBeNull();
  });

  it('hàng theo thứ tự API (thiếu nhiều lên đầu), 8 chấm có nhãn, số gộp dưới tên cho màn hẹp', async () => {
    render(<FollowUpCard teamId="t1" range={RANGE} />);
    const table = await screen.findByRole('table', { name: 'Theo dõi báo cáo' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getByRole('rowheader').firstChild?.textContent)).toEqual([
      'Nhân Viên 1B',
      'Nhân Viên 1A',
    ]);
    const a = rows[1]!;
    expect(within(a).getAllByTitle('Đã gửi')).toHaveLength(6);
    expect(within(a).getAllByTitle('Chưa gửi')).toHaveLength(1);
    expect(within(a).getAllByTitle('Nghỉ theo lịch')).toHaveLength(1);
    expect(within(a).getByRole('rowheader').textContent).toContain('18/19');
  });
});
