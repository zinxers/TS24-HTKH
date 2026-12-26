import { screen, within } from '@testing-library/react';
import type { MyKpi } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { overview, trend } from '../../../features/team/fixtures.test-utils';
import { ApiError, apiClient } from '../../../lib/api-client';
import { renderWithUser } from '../../../test/render-with-user';
import Page from './page';
import { LOAD_FAIL, expectRetry } from '../../../test/retry';

const USER = {
  id: 'u1',
  email: 'quan.ly.1@example.com',
  fullName: 'Trần Thị Quản Lý Một',
  role: 'manager' as const,
  teamId: 't1',
  avatarKey: null,
};
const MINE = { lines: [], tongSoLuong: 5, tongTien: 1000, byPhanLoai: {}, byDay: [], items: [] } as unknown as MyKpi;

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(apiClient.kpi, 'mine').mockResolvedValue(MINE);
  vi.spyOn(apiClient.kpi, 'trend').mockImplementation(async (_t, unit) => trend(unit, [1, 2, 3]));
  vi.spyOn(apiClient.kpi, 'overview').mockResolvedValue(overview());
});

const as = (role: 'staff' | 'manager' | 'head') => renderWithUser(<Page />, { ...USER, role, teamId: role === 'head' ? null : 't1' });
const links = () => within(screen.getByRole('navigation', { name: 'Lối tắt' })).getAllByRole('link').map((a) => a.getAttribute('href'));

describe('trang /: lời chào', () => {
  it('hiện họ tên, vai trò; không còn email', () => {
    as('manager');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Xin chào, Trần Thị Quản Lý Một');
    expect(screen.getByText('Quản lý')).toBeInTheDocument();
    expect(screen.queryByText(/quan.ly.1@example.com/)).not.toBeInTheDocument();
  });

  it('nhãn vai trò Nhân Viên và kỳ đang chạy', () => {
    as('staff');
    expect(screen.getByText('Nhân Viên')).toBeInTheDocument();
    expect(screen.getByText(/^Kỳ tháng \d+: \d\d\/\d\d – \d\d\/\d\d$/)).toBeInTheDocument();
    expect(screen.getByText(/^Tuần \d+: \d\d\/\d\d – \d\d\/\d\d$/)).toBeInTheDocument();
  });
});

describe('trang /: lối tắt theo vai trò', () => {
  it('nhân viên chỉ thấy 5 lối tắt', () => {
    as('staff');
    expect(links()).toEqual(['/kpi', '/ts24', '/kpi/mine', '/kpi/rates', '/schedule']);
  });

  it.each(['manager', 'head'] as const)('%s thấy đủ 9 lối tắt', (role) => {
    as(role);
    expect(links()).toEqual(['/kpi', '/ts24', '/kpi/mine', '/kpi/rates', '/schedule', '/team', '/reports', '/evaluation', '/accounts']);
    expect(screen.getByRole('link', { name: /Đánh giá nhân viên/ })).toHaveTextContent('Chấm điểm, duyệt, xuất Excel');
  });

  it('ô nào cũng có mô tả', () => {
    as('head');
    const desc = [...document.querySelectorAll('.home-link .d')].map((d) => d.textContent);
    expect(desc).toHaveLength(9);
    expect(desc).not.toContain('');
  });
});

describe('trang /: nhãn nhóm', () => {
  it.each(['Số liệu', 'Lối tắt'])('%s vẫn là heading cho screen reader nhưng ẩn mắt', (name) => {
    as('staff');
    expect(screen.getByRole('heading', { level: 2, name })).toHaveClass('visually-hidden');
  });
});

describe('trang /: thẻ số liệu theo vai trò', () => {
  it.each([
    ['staff', ['Ticket kỳ tháng của tôi', 'Hôm nay', 'KPI tạm tính kỳ tháng']],
    ['manager', ['Ticket team tuần trước', 'KPI tạm tính team tuần trước', 'Ticket kỳ tháng của tôi']],
    ['head', ['Ticket phòng tuần trước', 'Ticket phòng kỳ tháng', 'KPI tạm tính phòng kỳ tháng', 'Nhân sự đã báo cáo kỳ này']],
  ] as const)('%s', async (role, labels) => {
    as(role);
    const region = screen.getByRole('region', { name: 'Số liệu' });
    for (const l of labels) expect(await within(region).findByText(l)).toBeInTheDocument();
  });

  it('trưởng phòng có sparkline tuần và thanh nhân sự', async () => {
    as('head');
    expect(await screen.findByRole('img', { name: 'Ticket 11 tuần đã xong' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '4 trên 8 người' })).toBeInTheDocument();
  });

  it('lỗi API: báo lỗi, lời chào và lối tắt vẫn còn', async () => {
    vi.mocked(apiClient.kpi.mine).mockRejectedValue(new ApiError('UNAUTHENTICATED', 401, 'Phiên đăng nhập đã hết'));
    as('staff');
    expect(await screen.findByRole('alert')).toHaveTextContent('Phiên đăng nhập đã hết');
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(links()).toHaveLength(5);
  });
});

it('trang /: tải số liệu lỗi, Thử lại hiện thẻ', async () => {
  vi.mocked(apiClient.kpi.mine).mockRejectedValueOnce(LOAD_FAIL);
  as('staff');
  await expectRetry(() => screen.findByText('5'));
});
