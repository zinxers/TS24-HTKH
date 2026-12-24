import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { clearOdooOptions } from '../ts24/useOdooOptions';
import { LoginForm } from './LoginForm';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('../ts24/useOdooOptions', () => ({ clearOdooOptions: vi.fn() }));

const USER = { id: 'u1', email: 'a@b.vn', fullName: 'A', role: 'staff' as const, teamId: 't1', avatarKey: null };

function fill() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.vn' } });
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'matkhau' } });
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
}

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  replace.mockReset();
  vi.mocked(clearOdooOptions).mockClear();
});

describe('LoginForm', () => {
  it('thẻ kính góc vát: logo, tiêu đề hai màu, mảnh kính trang trí ẩn với trình đọc', () => {
    const { container } = render(<LoginForm />);
    expect(screen.getByRole('img', { name: 'TS24 Hỗ trợ khách hàng' })).toBeInTheDocument();
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1).toHaveTextContent(/^Đăng nhập$/);
    expect(h1.querySelector('.accent')).toHaveTextContent('nhập');
    const shards = container.querySelectorAll('.login-shard');
    expect(shards).toHaveLength(2);
    for (const s of shards) expect(s).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toHaveClass('login-submit');
  });

  it('ô nhập có biểu tượng trang trí, nút hiện mật khẩu là biểu tượng con mắt', () => {
    const { container } = render(<LoginForm />);
    expect(container.querySelectorAll('.login-input > svg[aria-hidden="true"]')).toHaveLength(2);
    const eye = screen.getByRole('button', { name: 'Hiện mật khẩu' });
    expect(eye.textContent).toBe('');
    expect(eye.querySelector('svg')).not.toBeNull();
  });

  it('ô nhập có nhãn và autocomplete đúng', () => {
    render(<LoginForm />);
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Mật khẩu')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Mật khẩu')).toHaveAttribute('autocomplete', 'current-password');
  });

  it('gửi email/mật khẩu, khóa nút khi chờ, đúng thì về /', async () => {
    let resolve!: (u: typeof USER) => void;
    const login = vi.spyOn(apiClient.auth, 'login').mockReturnValue(new Promise((r) => (resolve = r)));
    render(<LoginForm />);
    fill();
    expect(login).toHaveBeenCalledWith({ email: 'a@b.vn', password: 'matkhau', remember: false });
    expect(await screen.findByRole('button', { name: /Đang đăng nhập/ })).toBeDisabled();
    resolve(USER);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(vi.mocked(clearOdooOptions)).toHaveBeenCalledBefore(replace);
  });

  it('lỗi từ API → hiện đúng message, mở lại nút', async () => {
    vi.spyOn(apiClient.auth, 'login').mockRejectedValue(
      new ApiError('AUTH', 401, 'Email hoặc mật khẩu không đúng'),
    );
    render(<LoginForm />);
    fill();
    expect(await screen.findByRole('alert')).toHaveTextContent('Email hoặc mật khẩu không đúng');
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeEnabled();
    expect(replace).not.toHaveBeenCalled();
    expect(clearOdooOptions).not.toHaveBeenCalled();
  });
  it('nút Hiện/Ẩn đổi kiểu ô mật khẩu, không gửi form', () => {
    const login = vi.spyOn(apiClient.auth, 'login');
    render(<LoginForm />);
    const pw = screen.getByLabelText('Mật khẩu');
    fireEvent.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }));
    expect(pw).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn mật khẩu' }));
    expect(pw).toHaveAttribute('type', 'password');
    expect(login).not.toHaveBeenCalled();
  });

  it('rê chuột trên thẻ: nghiêng 3D theo con trỏ, rời thẻ thì phẳng lại', () => {
    const { container } = render(<LoginForm />);
    const card = container.querySelector('.login-card') as HTMLElement;
    card.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) });
    expect(card).not.toHaveAttribute('data-tilt');
    fireEvent.pointerEnter(card, { pointerType: 'mouse' });
    // Khung đo lúc vào thẻ; thẻ nghiêng làm khung đổi thì không được tính lại (tránh vòng lặp rung).
    card.getBoundingClientRect = () => ({ left: 50, top: 50, width: 10, height: 10, right: 60, bottom: 60, x: 50, y: 50, toJSON: () => ({}) });
    fireEvent.pointerMove(card, { clientX: 0, clientY: 0 });
    expect(card).toHaveAttribute('data-tilt');
    expect(card.style.getPropertyValue('--rx')).toBe('6deg');
    expect(card.style.getPropertyValue('--ry')).toBe('-6deg');
    fireEvent.pointerLeave(card);
    expect(card).not.toHaveAttribute('data-tilt');
  });

  it('người dùng giảm chuyển động: không nghiêng', () => {
    const mm = vi.spyOn(window, 'matchMedia').mockImplementation(
      (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
    );
    const { container } = render(<LoginForm />);
    const card = container.querySelector('.login-card') as HTMLElement;
    fireEvent.pointerEnter(card, { pointerType: 'mouse' });
    fireEvent.pointerMove(card, { clientX: 0, clientY: 0 });
    expect(card.style.getPropertyValue('--rx')).toBe('');
    expect(card).not.toHaveAttribute('data-tilt');
    mm.mockRestore();
  });

  it('viền sáng chạy quanh và vệt sáng lướt qua: lớp trang trí ẩn với trình đọc', () => {
    const { container } = render(<LoginForm />);
    expect(container.querySelector('.login-rim')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.login-sheen')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('LoginForm: ghi nhớ đăng nhập', () => {
  const KEY = 'ts24-htkh:login-remember';
  const box = () => screen.getByRole('checkbox', { name: /Ghi nhớ đăng nhập trên máy này/ });

  it('có ô tick, tên ngắn, dòng nhắc là mô tả; mặc định không tick', () => {
    render(<LoginForm />);
    expect(box()).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Ghi nhớ đăng nhập trên máy này' })).toBe(box());
    expect(box()).toHaveAccessibleDescription('Giữ đăng nhập tới 30 ngày. Không chọn khi dùng máy chung.');
  });

  it('tick rồi gửi: remember true, nhớ lựa chọn', async () => {
    const login = vi.spyOn(apiClient.auth, 'login').mockResolvedValue(USER);
    render(<LoginForm />);
    fireEvent.click(box());
    fill();
    expect(login).toHaveBeenCalledWith({ email: 'a@b.vn', password: 'matkhau', remember: true });
    expect(localStorage.getItem(KEY)).toBe('1');
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
  });

  it('lần trước đã tick: mở trang thấy ô đã tick; bỏ tick thì lưu 0', async () => {
    localStorage.setItem(KEY, '1');
    render(<LoginForm />);
    await waitFor(() => expect(box()).toBeChecked());
    fireEvent.click(box());
    expect(localStorage.getItem(KEY)).toBe('0');
  });

  it('localStorage lỗi: vẫn hiện và gửi được', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('chặn');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('chặn');
    });
    const login = vi.spyOn(apiClient.auth, 'login').mockResolvedValue(USER);
    render(<LoginForm />);
    fireEvent.click(box());
    fill();
    expect(login).toHaveBeenCalledWith({ email: 'a@b.vn', password: 'matkhau', remember: true });
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
  });

  it('đang gửi thì ô tick bị khóa', async () => {
    vi.spyOn(apiClient.auth, 'login').mockReturnValue(new Promise(() => {}));
    render(<LoginForm />);
    fill();
    await waitFor(() => expect(box()).toBeDisabled());
  });
});
