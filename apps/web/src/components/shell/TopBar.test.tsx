import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TopBar } from './TopBar';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/' }));

describe('TopBar', () => {
  it('chưa có vai trò: chỉ nút Giao diện, không bảng lệnh, không userMenu', () => {
    render(<TopBar role={null} userMenu={<span>menu</span>} />);
    expect(screen.getByRole('button', { name: 'Giao diện' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mở bảng lệnh (Ctrl K)' })).toBeNull();
    expect(screen.queryByText('menu')).toBeNull();
  });

  it('staff: userMenu, nút bảng lệnh và nút Giao diện', () => {
    render(<TopBar role="staff" userMenu={<span>menu</span>} />);
    expect(screen.getByText('menu')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mở bảng lệnh (Ctrl K)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Giao diện' })).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveClass('topbar');
  });
});
