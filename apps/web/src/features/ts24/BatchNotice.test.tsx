import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { BatchNotice } from './BatchNotice';

const ui = (running: boolean, summary: string | null, done = 0) => (
  <>
    <input aria-label="Ô khác" />
    <BatchNotice running={running} label="Đang tạo ticket, giữ tab này mở" done={done} total={3} onStop={vi.fn()} summary={summary}>
      <button type="button">Lọc</button>
    </BatchNotice>
  </>
);
const frame = () => document.querySelector('[tabindex="-1"]');

it('bắt đầu chạy: focus vào khung; trình đọc chỉ nghe nhãn, không nghe bộ đếm hay nút', () => {
  const { rerender } = render(ui(false, null));
  expect(frame()).not.toHaveFocus();
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  rerender(ui(true, null));
  expect(frame()).toHaveFocus();
  expect(screen.getByRole('status')).toHaveTextContent(/^Đang tạo ticket, giữ tab này mở$/);
  rerender(ui(true, null, 2));
  expect(screen.getByText('· 2/3')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent(/^Đang tạo ticket, giữ tab này mở$/);
  expect(screen.getByRole('progressbar', { name: 'Tiến độ' })).toHaveValue(2);
});

it('chạy xong khi focus đang trong khung (nút Dừng) hoặc ở body: focus khung kết quả', () => {
  const { rerender } = render(ui(true, null));
  screen.getByRole('button', { name: 'Dừng' }).focus();
  rerender(ui(false, 'Đã tạo 3 ticket'));
  expect(frame()).toHaveFocus();
  expect(screen.getByRole('status')).toHaveTextContent(/^Đã tạo 3 ticket$/);
  expect(screen.queryByRole('button', { name: 'Dừng' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Lọc' })).toBeInTheDocument();
  rerender(ui(true, null));
  (document.activeElement as HTMLElement).blur();
  rerender(ui(false, 'Đã tạo 3 ticket'));
  expect(frame()).toHaveFocus();
});

it('chạy xong khi đang gõ chỗ khác: giữ nguyên focus', () => {
  const { rerender } = render(ui(true, null));
  screen.getByLabelText('Ô khác').focus();
  rerender(ui(false, 'Đã tạo 3 ticket'));
  expect(screen.getByLabelText('Ô khác')).toHaveFocus();
});
