import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { isoDate } from '@ts24-htkh/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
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
      vi.spyOn(save, 'saveBlob').mockResolvedValue(undefined);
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

describe('Ô sửa chưa lưu', () => {
  const cell = (name: string | RegExp) => screen.getByRole('button', { name });
  const click = (name: string | RegExp) => fireEvent.click(cell(name));
  const inDialog = (name: string) => within(dialog()).getByRole('button', { name });
  const open = async (extra?: React.ReactNode) => {
    renderWithUser(
      <>
        {extra}
        <ScheduleScreen />
      </>,
      HEAD,
    );
    await screen.findByRole('table');
  };
  const T5 = /Quản Lý, Thứ 5/;

  it('ô lệch 40h và ô đã sửa có dấu bằng chữ; chip đếm ô; bấm lại thì hết chưa lưu', async () => {
    await open();
    expect(cell(/Nhân Viên Một, Thứ 7/)).toHaveAccessibleName(/: Làm việc, lệch 40h$/);
    click(T5); // OFF chiều dời từ T4 sang T5
    expect(cell(T5)).toHaveAccessibleName(/: OFF CHIỀU, đã sửa$/);
    expect(cell(/Quản Lý, Thứ 4/)).toHaveAccessibleName(/: Làm việc, đã sửa$/);
    expect(screen.getByText('2 ô sửa chưa lưu')).toBeInTheDocument();
    click(/Quản Lý, Thứ 4/);
    expect(screen.queryByText(/ô sửa chưa lưu/)).toBeNull();
    expect(cell('Lưu nháp')).toBeDisabled();
  });

  it('Bỏ thay đổi hỏi xác nhận rồi trả về bản đã lưu', async () => {
    await open();
    click(T5);
    click('Bỏ thay đổi');
    fireEvent.click(inDialog('Hủy'));
    expect(screen.getByText('2 ô sửa chưa lưu')).toBeInTheDocument();
    click('Bỏ thay đổi');
    fireEvent.click(inDialog('Bỏ thay đổi'));
    await waitFor(() => expect(screen.queryByText('2 ô sửa chưa lưu')).toBeNull());
    expect(cell(/Quản Lý, Thứ 4/)).toHaveAccessibleName(/: OFF CHIỀU$/);
    expect(screen.queryByRole('button', { name: 'Bỏ thay đổi' })).toBeNull();
    await waitFor(() => expect(cell(/Quản Lý, Thứ 4/)).toHaveFocus()); // nút đã bấm không còn
  });

  it('đổi tháng: Ở lại giữ nguyên, Bỏ thay đổi đi ngay, không lưu', async () => {
    const save = vi.spyOn(apiClient.schedule, 'saveDraft');
    await open();
    click(T5);
    click('Tháng sau');
    expect(within(dialog()).getByRole('heading', { name: 'Lưu 2 ô đã sửa?' })).toBeInTheDocument();
    fireEvent.click(inDialog('Ở lại'));
    expect(get).toHaveBeenCalledTimes(1);
    click('Tháng sau');
    fireEvent.click(inDialog('Bỏ thay đổi'));
    await waitFor(() => expect(get).toHaveBeenLastCalledWith('2027-01'));
    expect(save).not.toHaveBeenCalled();
  });

  it('đổi tháng: Lưu nháp lưu xong mới đi', async () => {
    let done!: () => void;
    const save = vi
      .spyOn(apiClient.schedule, 'saveDraft')
      .mockImplementation((_m, p) => new Promise((ok) => (done = () => ok(view({ draft: p, version: 4 })))));
    await open();
    click(T5);
    click('Tháng sau');
    fireEvent.click(inDialog('Lưu nháp'));
    expect(save).toHaveBeenCalledWith('2026-12', expect.anything(), 3);
    expect(get).toHaveBeenCalledTimes(1);
    await act(async () => done());
    await waitFor(() => expect(get).toHaveBeenLastCalledWith('2027-01'));
  });

  it('bấm link: lưu lỗi 409 thì ở lại, còn ô đã sửa, hiện lỗi; lưu được thì đi', async () => {
    const went = vi.fn((e: React.MouseEvent) => e.preventDefault());
    const save = vi
      .spyOn(apiClient.schedule, 'saveDraft')
      .mockRejectedValueOnce(new ApiError('CONFLICT', 409, 'Lịch vừa được sửa ở nơi khác, tải lại trang'))
      .mockImplementation(async (_m, p) => view({ draft: p, version: 4 }));
    await open(<a href="/kpi" onClick={went}>Báo cáo KPI</a>);
    click(T5);
    const link = screen.getByRole('link', { name: 'Báo cáo KPI' });
    fireEvent.click(link);
    expect(inDialog('Ở lại')).toBeInTheDocument();
    fireEvent.click(inDialog('Lưu nháp'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Lịch vừa được sửa ở nơi khác');
    expect(screen.getByText('2 ô sửa chưa lưu')).toBeInTheDocument();
    expect(went).not.toHaveBeenCalled();
    fireEvent.click(link);
    fireEvent.click(inDialog('Lưu nháp'));
    await waitFor(() => expect(went).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledTimes(2);
    // Vẫn ở trang này (link không chuyển được): lần sửa sau vẫn phải hỏi.
    click(/Quản Lý, Thứ 6/);
    fireEvent.click(link);
    expect(inDialog('Ở lại')).toBeInTheDocument();
    expect(went).toHaveBeenCalledTimes(1);
  });
});

describe('Công bố', () => {
  const publishBtn = () => screen.getByRole('button', { name: 'Công bố' });

  it('đã công bố và không sửa: nút tắt; sửa một ô: bật lại', async () => {
    get.mockResolvedValue(view({ status: 'published', published: plan() }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
    expect(publishBtn()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: CELL }));
    expect(publishBtn()).toBeEnabled();
    fireEvent.click(publishBtn());
    expect(within(dialog()).getByRole('heading', { name: 'Công bố lịch tháng 12/2026?' })).toBeInTheDocument();
    expect(dialog()).toHaveTextContent('Mọi người sẽ thấy lịch này. 1 ô đã sửa được lưu trước.');
    expect(dialog().querySelector('.key')).toBeNull(); // sửa xong là hết cảnh báo
  });

  it('7 cảnh báo: liệt kê 5 dòng và "và 2 cảnh báo khác"', async () => {
    const p = plan();
    p.weeks = ['2026-12-04', '2026-12-11'].map((d) => isoDate(d));
    const v = p.people[2]!;
    p.people = [
      ...p.people.slice(0, 2).map((x) => ({ ...x, weeks: [x.weeks[0]!, x.weeks[0]!] })),
      ...[1, 2, 3, 4, 5, 6, 7].map((i) => ({ ...v, userId: `v${i}`, name: `Nhân Viên ${i}`, weeks: [{ sat: true, pm: null }, { sat: true, pm: 2 as const }] })),
    ];
    get.mockResolvedValue(view({ draft: p }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
    fireEvent.click(publishBtn());
    expect(within(dialog()).getByText('Còn 7 cảnh báo, vẫn công bố được:')).toHaveClass('key');
    const li = within(dialog()).getAllByRole('listitem').map((x) => x.textContent);
    expect(li).toHaveLength(6);
    expect(li[0]).toBe('Nhân Viên 1 tuần 1: lệch 40h (làm T7 nhưng không OFF chiều)');
    expect(li[5]).toBe('và 2 cảnh báo khác');
  });
});
