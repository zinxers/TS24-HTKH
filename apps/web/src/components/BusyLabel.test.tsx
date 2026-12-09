import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BusyLabel } from './BusyLabel';

describe('BusyLabel', () => {
  it('bận: vòng xoay ẩn với trình đọc màn hình + chữ đang chạy', () => {
    const { container } = render(
      <button type="button">
        <BusyLabel busy label="Lưu" busyLabel="Đang lưu…" />
      </button>,
    );
    expect(screen.getByRole('button')).toHaveTextContent('Đang lưu…');
    expect(container.querySelector('.spinner')).toHaveAttribute('aria-hidden', 'true');
  });

  it('không bận: chỉ nhãn', () => {
    const { container } = render(
      <button type="button">
        <BusyLabel busy={false} label="Lưu" busyLabel="Đang lưu…" />
      </button>,
    );
    expect(screen.getByRole('button')).toHaveTextContent('Lưu');
    expect(container.querySelector('.spinner')).toBeNull();
  });
});
