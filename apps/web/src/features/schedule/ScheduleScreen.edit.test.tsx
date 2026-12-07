import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithUser } from '../../test/render-with-user';
import { ScheduleScreen } from './ScheduleScreen';
import { get, HEAD, useScheduleMocks } from './schedule-screen.fixtures';

useScheduleMocks();

const CELL = /Nhân Viên Một, Thứ 3 01\/12/;

describe('ScheduleScreen đang sửa ô', () => {
  it('đổi hồ sơ (cùng id) không tải lại lịch, không mất ô đã sửa', async () => {
    const { value } = renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: CELL }));
    const edited = screen.getByRole('button', { name: CELL }).getAttribute('aria-label');
    expect(screen.getByRole('button', { name: 'Lưu nháp' })).toBeEnabled();
    act(() => value.setMe({ ...HEAD, fullName: 'Tên Mới' }));
    expect(get).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: CELL })).toHaveAttribute('aria-label', edited);
    expect(screen.getByRole('button', { name: 'Lưu nháp' })).toBeEnabled();
  });
});
