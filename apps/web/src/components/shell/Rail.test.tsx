import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Rail } from './Rail';

const path = vi.hoisted(() => ({ current: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));

beforeEach(() => {
  path.current = '/';
});

describe('Rail', () => {
  it('chưa có vai trò: chỉ logo, không link', () => {
    render(<Rail role={null} />);
    expect(screen.getByRole('img', { name: 'TS24 Hỗ trợ khách hàng' })).toBeInTheDocument();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('staff ở /kpi/rates: 4 mục, Báo cáo KPI đang chọn, không có mục lead', () => {
    path.current = '/kpi/rates';
    render(<Rail role="staff" />);
    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    expect(within(nav).getAllByRole('link')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'Báo cáo KPI' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: 'Quản lý tài khoản' })).toBeNull();
  });

  it('head ở /accounts: 6 mục, Quản lý tài khoản đang chọn', () => {
    path.current = '/accounts';
    render(<Rail role="head" />);
    expect(screen.getAllByRole('link')).toHaveLength(6);
    expect(screen.getByRole('link', { name: 'Quản lý tài khoản' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute('aria-current');
  });

  it('mỗi link có tooltip .tip chứa nhãn, ẩn với trình đọc màn hình', () => {
    render(<Rail role="staff" />);
    for (const link of screen.getAllByRole('link')) {
      const tip = link.querySelector('.tip');
      expect(tip).toHaveAttribute('aria-hidden', 'true');
      expect(tip?.textContent).toBe(link.getAttribute('aria-label'));
    }
  });
});
