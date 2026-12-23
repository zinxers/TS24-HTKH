import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { TEAMS } from './fixtures.test-utils';
import { MemberPanel } from './MemberPanel';
import { LOAD_FAIL, expectRetry } from '../../test/retry';

const RANGE = { start: '2026-10-16', end: '2026-11-15' } as never;

beforeEach(() => vi.restoreAllMocks());

describe('MemberPanel', () => {
  it('tiêu đề tên · ticket · tiền; thời điểm theo giờ VN', async () => {
    vi.spyOn(apiClient.kpi, 'member').mockResolvedValue({
      team: TEAMS[0]!,
      userId: 'u1',
      fullName: 'Lê Thị An',
      avatarKey: 'k1',
      money: 331500,
      items: [{ createdAt: '2026-11-15T16:30:00.000Z', ticket: 'TICKET/1', kenh: 'PI Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'X', amount: 1 }],
    });
    render(<MemberPanel teamId="t1" userId="u1" range={RANGE} onClose={() => undefined} />);
    const panel = await screen.findByRole('region', { name: 'Chi tiết thành viên' });
    expect(await within(panel).findByRole('heading', { name: 'Lê Thị An · 1 ticket · 331.500 đ' })).toBeInTheDocument();
    expect(panel.querySelector('.avatar img')).toHaveAttribute('src', '/api/v1/users/u1/avatar?v=k1');
    // 16:30Z = 23:30 ngày 15 giờ VN.
    expect(within(panel).getByText('15/11/2026 23:30')).toBeInTheDocument();
  });

  it('lỗi 404 hiện message', async () => {
    vi.spyOn(apiClient.kpi, 'member').mockRejectedValue(new ApiError('NOT_FOUND', 404, 'Không tìm thấy thành viên'));
    render(<MemberPanel teamId="t1" userId="x" range={RANGE} onClose={() => undefined} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy thành viên');
  });
});

it('tải lỗi: Thử lại hiện dòng KPI', async () => {
  vi.spyOn(apiClient.kpi, 'member')
    .mockRejectedValueOnce(LOAD_FAIL)
    .mockResolvedValue({ team: TEAMS[0]!, userId: 'u1', fullName: 'Lê Thị An', avatarKey: null, money: 0, items: [] });
  render(<MemberPanel teamId="t1" userId="u1" range={RANGE} onClose={() => undefined} />);
  await expectRetry(() => screen.findByRole('table', { name: 'Dòng KPI của thành viên' }));
});

it('mở chi tiết, đổi người: cuộn tới khung và đưa focus vào khung', async () => {
  vi.spyOn(apiClient.kpi, 'member').mockResolvedValue({ team: TEAMS[0]!, userId: 'u1', fullName: 'Lê Thị An', avatarKey: null, money: 0, items: [] });
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
  const { rerender } = render(<MemberPanel teamId="t1" userId="u1" range={RANGE} onClose={() => undefined} />);
  const panel = screen.getByRole('region', { name: 'Chi tiết thành viên' });
  expect(scroll.mock.contexts).toEqual([panel]);
  expect(panel).toHaveFocus();
  await screen.findByRole('table');
  expect(scroll).toHaveBeenCalledTimes(1);
  rerender(<MemberPanel teamId="t1" userId="u2" range={RANGE} onClose={() => undefined} />);
  await screen.findByRole('table');
  expect(scroll).toHaveBeenCalledTimes(2);
});

describe('MemberPanel: nhiều dòng', () => {
  const mock = (n: number) =>
    vi.spyOn(apiClient.kpi, 'member').mockImplementation(async (_t, userId) => ({
      team: TEAMS[0]!, userId, fullName: userId, avatarKey: null, money: 0,
      items: Array.from({ length: n }, (_, i) => ({ createdAt: '2026-11-15T09:00:00.000Z', ticket: `TICKET/${i}`, kenh: 'PI Hoàn Thành' as const, phanLoai: 'Hỗ trợ sử dụng' as const, noiDung: 'X', amount: 1 })),
    }));
  const panel = (userId: string) => <MemberPanel teamId="t1" userId={userId} range={RANGE} onClose={() => undefined} />;
  const count = async () => (await screen.findByRole('table')).querySelectorAll('tbody tr').length;

  it('132 dòng: hiện 50, bấm hai lần thì đủ và nút mất; đổi người thì về 50', async () => {
    mock(132);
    const { rerender } = render(panel('u1'));
    expect(await count()).toBe(50);
    expect(screen.getByText('Đang hiện 50 / 132')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm 50 dòng' }));
    expect(await count()).toBe(100);
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm 32 dòng' }));
    expect(await count()).toBe(132);
    expect(screen.queryByRole('button', { name: /Xem thêm/ })).toBeNull();
    expect(screen.getByText('Đang hiện 132 / 132')).toHaveFocus(); // nút vừa bấm không còn
    rerender(panel('u2'));
    await screen.findByRole('heading', { name: /^u2/ });
    expect(await count()).toBe(50);
  });

  it('50 dòng trở xuống: không có nút', async () => {
    mock(50);
    render(panel('u1'));
    expect(await count()).toBe(50);
    expect(screen.queryByText(/Đang hiện/)).toBeNull();
  });
});
