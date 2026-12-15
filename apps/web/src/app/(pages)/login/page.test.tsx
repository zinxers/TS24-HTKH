import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LoginPage from './page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('next/font/google', () => ({ Space_Grotesk: () => ({ variable: 'font-display-var' }) }));

describe('/login', () => {
  it('một h1, đúng một logo (trong form), tên công ty; không còn ảnh minh họa', () => {
    const { container } = render(<LoginPage />);
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Đăng nhập']);
    const logos = screen.getAllByRole('img', { name: 'TS24 Hỗ trợ khách hàng' });
    expect(logos).toHaveLength(1);
    expect(logos[0]!.closest('form')).not.toBeNull();
    expect(screen.getByText('Công ty Cổ phần TS24 · Phòng Hỗ trợ Khách hàng')).toBeInTheDocument();
    expect(container.querySelector('img[src="/login-art.png"]')).toBeNull();
    expect(container.querySelector('main')).toHaveClass('login-page', 'font-display-var');
  });
});
