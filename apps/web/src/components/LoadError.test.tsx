import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { LoadError } from './LoadError';

it('LoadError: báo lỗi và bấm Thử lại gọi onRetry một lần', () => {
  const onRetry = vi.fn();
  render(<LoadError message="Mất kết nối" onRetry={onRetry} />);
  expect(screen.getByRole('alert')).toHaveTextContent(/^Mất kết nối$/);
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});
