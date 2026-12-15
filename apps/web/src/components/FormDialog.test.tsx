import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FormDialog } from './FormDialog';

const dialog = (props: { busy?: boolean; busyLabel?: string }) => (
  <FormDialog title="Kế hoạch năm" submitLabel="Tải Excel" onSubmit={vi.fn()} onCancel={vi.fn()} {...props}>
    <p>nội dung</p>
  </FormDialog>
);

describe('FormDialog', () => {
  it('bận: nút gửi có aria-busy, vòng xoay và busyLabel', () => {
    const { container } = render(dialog({ busy: true, busyLabel: 'Đang tạo file…' }));
    const submit = screen.getByRole('button', { name: 'Đang tạo file…', hidden: true });
    expect(submit).toHaveAttribute('aria-busy', 'true');
    expect(submit).toBeDisabled();
    expect(container.querySelector('.spinner')).not.toBeNull();
  });

  it('bận không có busyLabel: chữ mặc định Đang xử lý…', () => {
    render(dialog({ busy: true }));
    expect(screen.getByRole('button', { name: 'Đang xử lý…', hidden: true })).toBeInTheDocument();
  });

  it('không bận: nhãn gửi, không vòng xoay', () => {
    const { container } = render(dialog({}));
    expect(screen.getByRole('button', { name: 'Tải Excel', hidden: true })).toHaveAttribute('aria-busy', 'false');
    expect(container.querySelector('.spinner')).toBeNull();
  });

  it('nút × Đóng gọi onCancel', async () => {
    const onCancel = vi.fn();
    render(
      <FormDialog title="Kế hoạch năm" submitLabel="Tải Excel" onSubmit={vi.fn()} onCancel={onCancel}>
        <p>nội dung</p>
      </FormDialog>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Đóng', hidden: true }));
    await waitFor(() => expect(onCancel).toHaveBeenCalledTimes(1));
  });

  it('bận: nút × Đóng bị khóa', () => {
    render(dialog({ busy: true }));
    expect(screen.getByRole('button', { name: 'Đóng', hidden: true })).toBeDisabled();
  });
});
