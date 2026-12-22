import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';
import { ApiError } from '../lib/api-client';

/** Chỉ cho test: lỗi tải giả và bước "bấm Thử lại thì dữ liệu hiện, lỗi biến mất". */
export const LOAD_FAIL = new ApiError('INTERNAL', 500, 'Lỗi tải giả');

export async function expectRetry(loaded: () => Promise<unknown>) {
  expect(await screen.findByText('Lỗi tải giả')).toHaveAttribute('role', 'alert');
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  await loaded();
  await waitFor(() => expect(screen.queryByText('Lỗi tải giả')).toBeNull());
}
