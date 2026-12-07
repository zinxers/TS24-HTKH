import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import * as save from '../reports/saveBlob';
import { ScheduleScreen } from './ScheduleScreen';
import { dialog, get, HEAD, plan, useScheduleMocks, view } from './schedule-screen.fixtures';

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
  it('công bố lỗi sau khi đã lưu: bấm lại gửi version mới, không lưu lại', async () => {
    const saveDraft = vi
      .spyOn(apiClient.schedule, 'saveDraft')
      .mockImplementation(async (_m, p) => view({ draft: p, version: 4 }));
    const publish = vi
      .spyOn(apiClient.schedule, 'publish')
      .mockRejectedValueOnce(new Error('Mất mạng'))
      .mockResolvedValue(view({ status: 'published', published: plan(), version: 5 }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: CELL }));
    const publishOnce = async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Công bố' }));
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Công bố' }));
    };
    await publishOnce();
    await waitFor(() => expect(publish).toHaveBeenCalledTimes(1));
    expect(publish).toHaveBeenLastCalledWith('2026-12', 4);
    await screen.findByRole('alert');
    await publishOnce();
    await waitFor(() => expect(publish).toHaveBeenCalledTimes(2));
    expect(publish).toHaveBeenLastCalledWith('2026-12', 4);
    expect(saveDraft).toHaveBeenCalledTimes(1);
  });
  describe('Tải Excel', () => {
    const mockFile = () => {
      vi.spyOn(save, 'saveBlob').mockImplementation(() => {});
      return vi
        .spyOn(apiClient.schedule, 'file')
        .mockResolvedValue({ blob: new Blob(['x']), fileName: 'lich.xlsx' });
    };

    it('còn ô chưa lưu: hỏi trước, bấm Tải mới tải bản nháp đã lưu', async () => {
      const file = mockFile();
      renderWithUser(<ScheduleScreen />, HEAD);
      await screen.findByRole('table');
      fireEvent.click(screen.getByRole('button', { name: CELL }));
      fireEvent.click(screen.getByRole('button', { name: 'Tải Excel' }));
      const d = dialog();
      expect(d).toHaveTextContent('Tải Excel');
      expect(d).toHaveTextContent('File tải về là bản nháp đã lưu, không có các ô chưa lưu.');
      expect(file).not.toHaveBeenCalled();
      fireEvent.click(within(d).getByRole('button', { name: 'Tải' }));
      await waitFor(() => expect(file).toHaveBeenCalledWith('2026-12', 'draft'));
    });

    it('không có ô chưa lưu: tải ngay, không hỏi', async () => {
      const file = mockFile();
      renderWithUser(<ScheduleScreen />, HEAD);
      await screen.findByRole('table');
      fireEvent.click(screen.getByRole('button', { name: 'Tải Excel' }));
      await waitFor(() => expect(file).toHaveBeenCalledWith('2026-12', 'draft'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
