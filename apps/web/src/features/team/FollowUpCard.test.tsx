import type { CurrentUser, FollowUp } from '@ts24-htkh/shared';
import { isoDate } from '@ts24-htkh/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { FollowUpCard } from './FollowUpCard';
import { LOAD_FAIL, expectRetry } from '../../test/retry';

const USER: CurrentUser = {
  id: 'm',
  email: 'm@example.com',
  fullName: 'Quản Lý',
  role: 'manager',
  teamId: 't1',
  avatarKey: null,
};
const RANGE = { start: isoDate('2026-11-16'), end: isoDate('2026-12-15') };
const data = (over: Partial<FollowUp> = {}): FollowUp => ({
  workdays: 19,
  last8Days: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-14', '2026-12-15'].map((x) => isoDate(x)),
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
  it('đổi kỳ: thẻ giữ chiều cao cũ trong lúc chờ để bảng bên dưới không nhảy', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(158);
    const Host = () => {
      const [range, setRange] = useState(RANGE);
      return (
        <>
          <button onClick={() => setRange({ ...RANGE, end: isoDate('2026-12-10') })}>đổi kỳ</button>
          <FollowUpCard teamId="t1" range={range} />
        </>
      );
    };
    renderWithUser(<Host />, USER);
    await screen.findByText(/19 ngày làm việc/);
    let res!: (d: FollowUp) => void;
    spy.mockReturnValue(new Promise((r) => (res = r)));
    fireEvent.click(screen.getByRole('button', { name: 'đổi kỳ' }));
    const card = screen.getByRole('region', { name: 'Theo dõi báo cáo' });
    expect(card).toHaveStyle({ minHeight: '158px' });
    await act(async () => res(data({ workdays: 7 })));
    expect(card.style.minHeight).toBe('');
  });

  it('tóm tắt số ngày làm việc và người chưa gửi hôm nay; gọi API theo kỳ', async () => {
    renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
    expect(await screen.findByText(/19 ngày làm việc/)).toBeTruthy();
    expect(screen.getByText(/Hôm nay còn/).textContent).toBe(
      'Hôm nay còn 2 người chưa gửi: Nhân Viên 1B, Nhân Viên 1A',
    );
    expect(spy).toHaveBeenCalledWith('t1', { from: '2026-11-16', to: '2026-12-15' });
  });

  it('hàng đổi sang lưới ở màn hẹp nên bảng khai rõ vai trò', async () => {
    renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
    await screen.findByText(/19 ngày làm việc/);
    const table = document.querySelector('.fu-table')!;
    expect(table).toHaveAttribute('role', 'table');
    for (const tr of table.querySelectorAll('tr')) expect(tr).toHaveAttribute('role', 'row');
    for (const c of table.querySelectorAll('th, td')) expect(c.getAttribute('role')).toMatch(/^(cell|rowheader|columnheader)$/);
  });

  it('todayMissing null thì không có dòng hôm nay', async () => {
    spy.mockResolvedValue(data({ todayMissing: null }));
    renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
    await screen.findByText(/19 ngày làm việc/);
    expect(screen.queryByText(/Hôm nay/)).toBeNull();
  });

  const details = () => screen.getByText('Xem từng người').closest('details')!;

  it('còn người chưa gửi hôm nay: câu nằm ngoài details, details đóng', async () => {
    renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
    const line = await screen.findByText(/Hôm nay còn/);
    expect(line.closest('details')).toBeNull();
    expect(details()).not.toHaveAttribute('open');
    expect(within(details()).getByText(/19 ngày làm việc/)).toBeInTheDocument();
  });

  it('hôm nay mọi người đã gửi: details đóng', async () => {
    spy.mockResolvedValue(data({ todayMissing: [] }));
    renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
    expect((await screen.findByText('Hôm nay mọi người đã gửi')).closest('details')).toBeNull();
    expect(details()).not.toHaveAttribute('open');
  });

  it('không có câu "Hôm nay" (todayMissing null): details mở sẵn', async () => {
    spy.mockResolvedValue(data({ todayMissing: null }));
    renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
    await screen.findByText('Xem từng người');
    expect(details()).toHaveAttribute('open');
  });

  it.each([
    ['mở', data().todayMissing],
    ['đóng', null],
  ])('người dùng tự %s: render lại không ghi đè', async (_, todayMissing) => {
    spy.mockResolvedValue(data({ todayMissing }));
    function Harness() {
      const [n, setN] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setN(n + 1)}>
            render lại {n}
          </button>
          <FollowUpCard teamId="t1" range={RANGE} />
        </>
      );
    }
    renderWithUser(<Harness />, USER);
    await screen.findByText('Xem từng người');
    const want = !details().open;
    details().open = want;
    fireEvent.click(screen.getByRole('button', { name: /render lại/ }));
    expect(screen.getByRole('button', { name: 'render lại 1' })).toBeInTheDocument();
    expect(details().open).toBe(want);
  });

  it('0 ngày làm việc: một câu, không có bảng và chú giải', async () => {
    spy.mockResolvedValue(data({ workdays: 0, todayMissing: null }));
    renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
    expect(await screen.findByText('Kỳ này chưa có ngày làm việc nào để theo dõi.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('Xem từng người')).toBeNull();
    expect(document.querySelector('.fu-legend')).toBeNull();
  });

  it('đang tải: có khung chờ giữ chỗ, tải xong thì mất', async () => {
    let finish!: (d: FollowUp) => void;
    spy.mockReturnValue(new Promise((r) => (finish = r)));
    renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
    const card = screen.getByRole('region', { name: 'Theo dõi báo cáo' });
    expect(card).toHaveAttribute('aria-busy', 'true');
    expect(card.querySelectorAll('.sk').length).toBeGreaterThan(0);
    await act(async () => finish(data()));
    expect(card).toHaveAttribute('aria-busy', 'false');
    expect(card.querySelector('.sk')).toBeNull();
  });

  it('tải lỗi: không còn khung chờ', async () => {
    spy.mockRejectedValue(LOAD_FAIL);
    renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
    const card = (await screen.findByRole('alert')).closest('section')!;
    expect(card.querySelector('.sk')).toBeNull();
    expect(card).toHaveAttribute('aria-busy', 'false');
  });

  it('hàng theo thứ tự API (thiếu nhiều lên đầu), 8 chấm có nhãn, số gộp dưới tên cho màn hẹp', async () => {
    renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
    const table = await screen.findByRole('table', { name: 'Theo dõi báo cáo' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getByRole('rowheader').firstChild?.textContent)).toEqual([
      'Nhân Viên 1B',
      'Nhân Viên 1A',
    ]);
    const a = rows[1]!;
    expect(within(a).getAllByRole('img').map((x) => x.getAttribute('aria-label'))).toEqual([
      '07/12: Đã gửi', '08/12: Đã gửi', '09/12: Đã gửi', '10/12: Nghỉ theo lịch',
      '11/12: Đã gửi', '12/12: Chưa gửi', '14/12: Đã gửi', '15/12: Đã gửi',
    ]);
    expect(within(a).getByText('12/12')).toBeInTheDocument();
    expect(within(a).getByRole('rowheader').textContent).toContain('18/19');
  });

  it('đổi kỳ thì bỏ số liệu kỳ cũ trong lúc chờ', async () => {
    function Harness() {
      const [range, setRange] = useState(RANGE);
      return (
        <>
          <button
            type="button"
            onClick={() => setRange({ ...RANGE, start: isoDate('2026-12-01') })}
          >
            đổi
          </button>
          <FollowUpCard teamId="t1" range={range} />
        </>
      );
    }
    renderWithUser(<Harness />, USER);
    await screen.findByText(/19 ngày làm việc/);
    spy.mockReturnValue(new Promise(() => {}));
    fireEvent.click(screen.getByRole('button', { name: 'đổi' }));
    expect(screen.queryByText(/19 ngày làm việc/)).toBeNull();
  });

  it('401 thì gọi leave', async () => {
    spy.mockRejectedValue(new ApiError('AUTH', 401, 'Hết phiên'));
    const r = renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
    await waitFor(() => expect(r.value.leave).toHaveBeenCalled());
  });
});

it('tải lỗi: Thử lại hiện bảng theo dõi', async () => {
  spy.mockRejectedValueOnce(LOAD_FAIL);
  renderWithUser(<FollowUpCard teamId="t1" range={RANGE} />, USER);
  await expectRetry(() => screen.findByRole('table', { name: 'Theo dõi báo cáo' }));
});
