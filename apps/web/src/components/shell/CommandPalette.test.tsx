import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandPalette } from './CommandPalette';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => '/' }));
const applyTheme = vi.hoisted(() => vi.fn());
vi.mock('../../lib/theme', () => ({ applyTheme }));

const open = () => fireEvent.click(screen.getByRole('button', { name: 'Mở bảng lệnh (Ctrl K)' }));
const input = () => screen.getByRole('combobox', { name: 'Tìm trang' });
const pages = () =>
  within(screen.getByRole('group', { name: 'Trang' }))
    .getAllByRole('option')
    .map((o) => o.querySelector('b')?.textContent);

beforeEach(() => {
  push.mockReset();
  applyTheme.mockReset();
});
afterEach(() => {
  delete document.documentElement.dataset.theme;
  document.body.innerHTML = '';
});

describe('CommandPalette', () => {
  it('bấm nút: mở, focus ô tìm, liệt kê trang theo vai trò', () => {
    render(<CommandPalette role="manager" />);
    open();
    expect(screen.getByRole('dialog', { name: 'Bảng lệnh' })).toHaveAttribute('open');
    expect(input()).toHaveFocus();
    expect(pages()).toEqual([
      'Trang chủ',
      'Báo cáo KPI',
      'KPI của tôi',
      'Đơn giá KPI',
      'KPI theo team',
      'Tạo từ ảnh',
      'Ticket',
      'Email',
      'Đóng ticket',
      'Cấu hình TS24',
      'Lịch làm việc',
      'Báo cáo tổng hợp',
      'Đánh giá nhân viên',
      'Quản lý tài khoản',
    ]);
  });

  it('staff: không có KPI theo team, Quản lý tài khoản', () => {
    render(<CommandPalette role="staff" />);
    open();
    expect(pages()).not.toContain('KPI theo team');
    expect(pages()).not.toContain('Quản lý tài khoản');
  });

  it('gõ "dong" bỏ dấu: chỉ còn Đóng ticket', () => {
    render(<CommandPalette role="staff" />);
    open();
    fireEvent.change(input(), { target: { value: 'dong' } });
    expect(pages()).toEqual(['Đóng ticket']);
    expect(screen.queryByRole('group', { name: 'Thao tác' })).toBeNull();
  });

  it('ArrowDown rồi Enter: đi tới dòng thứ 2 và đóng', () => {
    render(<CommandPalette role="staff" />);
    open();
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    expect(input()).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[1]!.id);
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(push).toHaveBeenCalledWith('/kpi');
    expect(screen.queryByRole('dialog', { name: 'Bảng lệnh' })).toBeNull();
  });

  it('Ctrl+K và Meta+K trên document mở; Escape đóng', () => {
    render(<CommandPalette role="staff" />);
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog')).toHaveAttribute('open');
    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Bảng lệnh' })).toBeNull();
    fireEvent.keyDown(document, { key: 'K', metaKey: true });
    expect(screen.getByRole('dialog')).toHaveAttribute('open');
  });

  it('đang có dialog khác mở: Ctrl+K không mở chồng', () => {
    render(
      <>
        <dialog open aria-label="Khác" />
        <CommandPalette role="staff" />
      </>,
    );
    const notPrevented = fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    expect(notPrevented).toBe(true);
    expect(screen.queryByRole('dialog', { name: 'Bảng lệnh' })).toBeNull();
  });

  it('đang gõ trong ô nhập ngoài bảng lệnh: Ctrl+K vẫn mở và chặn mặc định', () => {
    render(
      <>
        <input aria-label="Ô khác" />
        <CommandPalette role="staff" />
      </>,
    );
    const other = screen.getByRole('textbox', { name: 'Ô khác' });
    other.focus();
    const notPrevented = fireEvent.keyDown(other, { key: 'k', ctrlKey: true });
    expect(notPrevented).toBe(false);
    expect(screen.getByRole('dialog', { name: 'Bảng lệnh' })).toHaveAttribute('open');
  });

  it.each([
    [undefined, 'dark'],
    ['light', 'dark'],
    ['dark', 'light'],
  ])('Thao tác đổi giao diện (data-theme=%s) → %s', (cur, next) => {
    if (cur) document.documentElement.dataset.theme = cur;
    render(<CommandPalette role="staff" />);
    open();
    fireEvent.change(input(), { target: { value: 'giao dien' } });
    expect(within(screen.getByRole('group', { name: 'Thao tác' })).getByRole('option')).toHaveTextContent('Đổi giao diện sáng/tối');
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(applyTheme).toHaveBeenCalledWith(next);
    expect(screen.queryByRole('dialog', { name: 'Bảng lệnh' })).toBeNull();
  });

  it('không có kết quả: báo Không tìm thấy trang', () => {
    render(<CommandPalette role="staff" />);
    open();
    fireEvent.change(input(), { target: { value: 'zzz' } });
    expect(screen.getByRole('status')).toHaveTextContent('Không tìm thấy trang');
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(push).not.toHaveBeenCalled();
  });

  it('chọn trang đi qua link thật: chặn rời trang (useLeaveGuard) bắt được, không router.push', () => {
    const caught: string[] = [];
    const guard = (e: MouseEvent) => {
      const a = (e.target as Element).closest('a[href]');
      if (!a) return;
      e.preventDefault();
      e.stopPropagation();
      caught.push(a.getAttribute('href')!);
    };
    document.addEventListener('click', guard, true);
    try {
      render(<CommandPalette role="manager" />);
      open();
      fireEvent.keyDown(input(), { key: 'ArrowDown' });
      fireEvent.keyDown(input(), { key: 'Enter' });
      open();
      fireEvent.click(screen.getByRole('option', { name: /Đơn giá KPI/ }));
    } finally {
      document.removeEventListener('click', guard, true);
    }
    expect(caught).toEqual(['/kpi', '/kpi/rates']);
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('đóng thì trả focus về nút mở', () => {
    render(<CommandPalette role="manager" />);
    const btn = screen.getByRole('button', { name: 'Mở bảng lệnh (Ctrl K)' });
    btn.focus();
    open();
    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(btn).toHaveFocus();
  });
});
