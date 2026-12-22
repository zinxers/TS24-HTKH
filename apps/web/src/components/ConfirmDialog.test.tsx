import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

function setup(props: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog
      open
      title="Khóa tài khoản"
      message="Khóa tài khoản của A?"
      confirmLabel="Khóa"
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { onConfirm, onCancel };
}

describe('ConfirmDialog', () => {
  it('hiện tiêu đề, nội dung; focus nút Hủy khi mở', () => {
    setup();
    expect(screen.getByRole('dialog', { name: 'Khóa tài khoản' })).toBeInTheDocument();
    expect(screen.getByText('Khóa tài khoản của A?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hủy' })).toHaveFocus();
  });

  it('bấm Xác nhận gọi onConfirm', () => {
    const { onConfirm } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Khóa' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('busy có vòng xoay; hết busy trở lại nhãn, bỏ aria-busy', () => {
    const props = { open: true, title: 'Khóa tài khoản', message: 'Khóa?', confirmLabel: 'Khóa', onConfirm: vi.fn(), onCancel: vi.fn() };
    const { container, rerender } = render(<ConfirmDialog {...props} busy />);
    const btn = screen.getByRole('button', { name: 'Đang xử lý…' });
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelector('.spinner')).not.toBeNull();
    rerender(<ConfirmDialog {...props} busy={false} />);
    expect(screen.getByRole('button', { name: 'Khóa' })).toHaveAttribute('aria-busy', 'false');
    expect(container.querySelector('.spinner')).toBeNull();
  });

  it('busy: nút xác nhận và Hủy bị khóa', () => {
    const { onConfirm } = setup({ busy: true });
    const confirm = screen.getByRole('button', { name: 'Đang xử lý…' });
    expect(confirm).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Hủy' })).toBeDisabled();
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('busyLabel thay chữ "Đang xử lý…" trên nút xác nhận', () => {
    setup({ busy: true, busyLabel: 'Đang gửi lượt 2/3' });
    expect(screen.getByRole('button', { name: 'Đang gửi lượt 2/3' })).toBeDisabled();
  });

  it('Esc (sự kiện cancel của dialog) và nút Hủy gọi onCancel', () => {
    const { onCancel } = setup();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('đang mở rồi đóng (không có animation) thì gỡ ngay', () => {
    const props = { title: 'T', message: 'M', confirmLabel: 'OK', onConfirm: vi.fn(), onCancel: vi.fn() };
    const { rerender } = render(<ConfirmDialog open {...props} />);
    rerender(<ConfirmDialog open={false} {...props} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('đóng xong trả focus về phần tử đã mở hộp thoại, kể cả khi nút bị khóa lúc đang xử lý', () => {
    const props = { title: 'T', message: 'M', confirmLabel: 'OK', onConfirm: vi.fn(), onCancel: vi.fn() };
    const { rerender } = render(
      <>
        <button type="button">Mở</button>
        <ConfirmDialog open={false} {...props} />
      </>,
    );
    const opener = screen.getByRole('button', { name: 'Mở' });
    opener.focus();
    rerender(
      <>
        <button type="button">Mở</button>
        <ConfirmDialog open busy {...props} />
      </>,
    );
    (document.activeElement as HTMLElement).blur();
    rerender(
      <>
        <button type="button">Mở</button>
        <ConfirmDialog open={false} {...props} />
      </>,
    );
    expect(opener).toHaveFocus();
  });

  it('đóng thì không hiện', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('nút × Đóng gọi onCancel; bận thì khóa', () => {
    const { onCancel } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('nút × Đóng khóa khi busy', () => {
    setup({ busy: true });
    expect(screen.getByRole('button', { name: 'Đóng' })).toBeDisabled();
  });

  it('có altLabel thì vẽ nút phụ, bấm gọi onAlt; không có thì không vẽ', () => {
    const onAlt = vi.fn();
    const { unmount } = render(
      <ConfirmDialog open title="T" message="M" confirmLabel="OK" altLabel="Thay mới" onAlt={onAlt} onConfirm={vi.fn()} onCancel={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Thay mới' }));
    expect(onAlt).toHaveBeenCalledTimes(1);
    unmount();
    setup();
    expect(screen.queryByRole('button', { name: 'Thay mới' })).not.toBeInTheDocument();
  });

  it('cancelLabel thay chữ Hủy, bấm gọi onCancel', () => {
    const { onCancel } = setup({ cancelLabel: 'Ở lại' });
    expect(screen.queryByRole('button', { name: 'Hủy' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ở lại' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('highlight hiện trước message; hộp thoại được mô tả bằng cả hai', () => {
    setup({ highlight: 'Không thu hồi được.' });
    const key = screen.getByText('Không thu hồi được.');
    expect(key).toHaveClass('key');
    expect(key.compareDocumentPosition(screen.getByText('Khóa tài khoản của A?'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Không thu hồi được. Khóa tài khoản của A?');
  });

  it('không có highlight: mô tả là message, không có đoạn .key', () => {
    setup();
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Khóa tài khoản của A?');
    expect(document.querySelector('.key')).toBeNull();
  });
});

it('finalFocus: đóng xong focus vào phần tử được chỉ, không về nút đã mở', () => {
  const props = { title: 'T', message: 'M', confirmLabel: 'OK', onConfirm: vi.fn(), onCancel: vi.fn(), finalFocus: () => screen.getByRole('textbox') };
  const ui = (open: boolean) => (
    <>
      <button type="button">Mở</button>
      <input />
      <ConfirmDialog open={open} {...props} />
    </>
  );
  const { rerender } = render(ui(false));
  screen.getByRole('button', { name: 'Mở' }).focus();
  rerender(ui(true));
  rerender(ui(false));
  expect(screen.getByRole('textbox')).toHaveFocus();
});
