import { isoDate, type SchedulePlan } from '@ts24-htkh/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import * as save from '../reports/saveBlob';
import { ScheduleScreen } from './ScheduleScreen';
import { ScheduleTable } from './ScheduleTable';
import { dialog, get, HEAD, MANAGER, plan, STAFF, useScheduleMocks, view } from './schedule-screen.fixtures';
import { LOAD_FAIL, expectRetry } from '../../test/retry';

vi.mock('next/navigation', () => {
  const router = { push: vi.fn() }; // cố định như router thật
  return { useRouter: () => router };
});

useScheduleMocks();

describe('ScheduleScreen', () => {
  it('mặc định tháng chứa hôm nay; ‹ › đổi tháng', async () => {
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    expect(get).toHaveBeenCalledWith('2026-12');
    fireEvent.click(screen.getByRole('button', { name: 'Tháng sau' }));
    await waitFor(() => expect(get).toHaveBeenLastCalledWith('2027-01'));
  });

  it('Nhân viên: chỉ bản công bố, không nút ghi, không có Bản nháp', async () => {
    get.mockResolvedValue(
      view({ status: 'published', published: plan(), draft: undefined, version: undefined }),
    );
    renderWithUser(<ScheduleScreen />, STAFF);
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: 'Bản nháp' })).not.toBeInTheDocument();
    for (const name of ['Lưu nháp', 'Công bố', 'Tạo lại', 'Tính lại', 'Cập nhật nhân sự'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tải Excel' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nhân Viên Một, Thứ 3/ })).not.toBeInTheDocument();
  });

  it('hàng của người đang xem có class me và chữ (bạn), người khác không', async () => {
    renderWithUser(<ScheduleScreen />, HEAD);
    const mine = await screen.findByRole('rowheader', { name: 'Trưởng Phòng (bạn)' });
    expect(mine.closest('tr')).toHaveClass('me');
    expect(document.querySelectorAll('tr.me')).toHaveLength(1);
    expect(screen.getAllByText('(bạn)')).toHaveLength(1);
    expect(screen.getByRole('rowheader', { name: 'Nhân Viên Một' })).toBeInTheDocument();
  });

  it('không truyền meId thì không đánh dấu hàng nào', () => {
    render(<ScheduleTable plan={plan()} label="tháng 12/2026" />);
    expect(document.querySelector('tr.me')).toBeNull();
    expect(screen.queryByText('(bạn)')).toBeNull();
  });

  it('khung cuộn của bảng nhận focus và có tên để cuộn bằng bàn phím', () => {
    render(<ScheduleTable plan={plan()} label="tháng 12/2026" />);
    const box = screen.getByRole('region', { name: 'Khung cuộn lịch tháng 12/2026' });
    expect(box).toHaveAttribute('tabindex', '0');
    expect(within(box).getByRole('table')).toBeInTheDocument();
  });

  it('Nhân viên: tháng chưa công bố → chỉ nói chưa công bố, không để lộ có bản nháp', async () => {
    get.mockResolvedValue(view({ draft: undefined, version: undefined }));
    renderWithUser(<ScheduleScreen />, STAFF);
    expect(await screen.findByText('Lịch tháng 12/2026 chưa được công bố.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText(/bản nháp/i)).toBeNull();
  });

  it('Nhân viên: thấy trạng thái tháng; chưa công bố thì có nút tới tháng trước đã công bố', async () => {
    get.mockImplementation(async (m) =>
      m === '2026-11' ? view({ month: m, status: 'published', published: plan(), draft: undefined }) : view({ month: m, status: 'none', draft: undefined, version: undefined }),
    );
    renderWithUser(<ScheduleScreen />, STAFF);
    expect(await screen.findByText('Chưa công bố')).toHaveClass('sch-status');
    fireEvent.click(await screen.findByRole('button', { name: 'Xem tháng 11/2026 (đã công bố)' }));
    expect(await screen.findByText('Đã công bố')).toBeInTheDocument();
    expect(screen.getByText('Tháng 11/2026')).toHaveFocus();
  });

  it('Nhân viên: tháng trước chưa công bố hoặc tải lỗi thì không có nút', async () => {
    get.mockResolvedValueOnce(view({ status: 'none', draft: undefined })).mockRejectedValue(LOAD_FAIL);
    renderWithUser(<ScheduleScreen />, STAFF);
    await screen.findByText('Lịch tháng 12/2026 chưa được công bố.');
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(1));
    expect(screen.queryByRole('button', { name: /^Xem tháng/ })).toBeNull();
  });

  it('Trưởng phòng: menu Thêm (màn hẹp) có đủ bốn việc ít dùng và chạy được', async () => {
    get.mockResolvedValue(view({ hasPrev: true }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    const more = screen.getByRole('button', { name: 'Thêm việc với lịch' });
    expect(more.closest('.sch-narrow')).not.toBeNull();
    for (const name of ['Tải Excel', 'Kế hoạch năm', 'Cập nhật nhân sự']) expect(screen.getByRole('button', { name }).closest('.sch-wide')).not.toBeNull();
    fireEvent.click(more);
    expect(screen.getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['Tải Excel', 'Kế hoạch năm', 'Cập nhật nhân sự', 'Tính lại']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cập nhật nhân sự' }));
    expect(screen.getByRole('dialog', { name: 'Cập nhật nhân sự' })).toBeInTheDocument();
  });

  it('ô mang chữ gọn cho màn rộng; tên đọc được giữ nguyên', () => {
    render(<ScheduleTable plan={plan()} label="tháng 12/2026" />);
    const cells = [...screen.getByRole('rowheader', { name: 'Trưởng Phòng' }).closest('tr')!.querySelectorAll('[data-s]')];
    expect(cells.map((c) => [c.textContent, c.getAttribute('data-s')])).toEqual([
      ['OFF CHIỀU', '½'], ['Làm việc', 'Làm'], ['Làm việc', 'Làm'], ['Làm việc', 'Làm'], ['Làm việc', 'Làm'],
    ]);
    expect(screen.getByRole('columnheader', { name: 'T3 01/12' })).toBeInTheDocument();
  });

  it('Trưởng phòng có bản nháp mà xem Bản công bố: chỉ chỗ xem bản nháp', async () => {
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    fireEvent.click(screen.getByRole('button', { name: 'Bản công bố' }));
    expect(screen.getByText('Tháng này chưa có bản công bố. Chuyển sang Bản nháp để xem.')).toBeInTheDocument();
  });

  it('nhãn trạng thái là role="status" để trình đọc báo khi lưu, công bố xong', async () => {
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    expect(screen.getByText('Chưa công bố')).toHaveAttribute('role', 'status');
  });

  it('hàng trạng thái luôn có trên bảng nháp: cảnh báo gập lại, chip và Bỏ thay đổi nằm trong hàng, không ở thanh công cụ', async () => {
    renderWithUser(<ScheduleScreen />, HEAD);
    const grid = await screen.findByRole('grid');
    const row = document.querySelector<HTMLElement>('.sch-state')!;
    expect(row.compareDocumentPosition(grid)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    const details = row.querySelector('details')!;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')).toHaveTextContent('1 cảnh báo (không chặn công bố)');
    expect(within(row).queryByRole('button', { name: 'Bỏ thay đổi' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: Làm việc' }));
    expect(document.querySelector('.sch-state')).toBe(row); // cùng một hàng, không thêm khối mới
    expect(within(row).getByText('Không có cảnh báo')).toBeInTheDocument();
    expect(within(row).getByText('1 ô sửa chưa lưu')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Bỏ thay đổi' })).toBeInTheDocument();
    expect(document.querySelector('.sch-bar')).not.toHaveTextContent(/chưa lưu|Bỏ thay đổi/);
  });

  it('danh sách cảnh báo đang mở: sửa ô thì khung giữ nguyên chiều cao, hết cảnh báo cũng không mất', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(120);
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    const details = document.querySelector<HTMLDetailsElement>('.sch-state details')!;
    // Hàng "ô sửa chưa lưu" giữ sẵn chỗ: khi danh sách mở nó nằm hàng riêng.
    expect(document.querySelector('.sch-state .sch-edited')).toBeEmptyDOMElement();
    details.open = true;
    fireEvent(details, new Event('toggle'));
    const list = screen.getByRole('list', { name: 'Cảnh báo lịch' });
    expect(list).toHaveStyle({ height: '120px' });
    fireEvent.click(screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: Làm việc' }));
    expect(details).toBeInTheDocument();
    expect(details.open).toBe(true);
    expect(details.querySelector('summary')).toHaveTextContent('Không có cảnh báo');
    expect(list).toBeInTheDocument();
    expect(list).toHaveStyle({ height: '120px' });
  });

  it('còn ô chưa lưu mà xem Bản công bố: chip hiện ở thanh công cụ, không lặp ở bản nháp', async () => {
    get.mockResolvedValue(view({ status: 'changed', published: plan() }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('group', { name: 'Phiên bản' });
    fireEvent.click(screen.getByRole('button', { name: 'Bản nháp' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: Làm việc' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bản công bố' }));
    expect(document.querySelector('.sch-bar')).toHaveTextContent('1 ô sửa chưa lưu');
    fireEvent.click(screen.getByRole('button', { name: 'Bản nháp' }));
    expect(screen.getAllByText('1 ô sửa chưa lưu')).toHaveLength(1);
  });

  it('bản công bố và Nhân viên không có hàng trạng thái', async () => {
    get.mockResolvedValue(view({ status: 'published', published: plan(), draft: undefined }));
    renderWithUser(<ScheduleScreen />, STAFF);
    await screen.findByRole('table');
    expect(document.querySelector('.sch-state')).toBeNull();
  });

  it('Trưởng phòng bấm ô T3 → OFF CHIỀU, cảnh báo biến mất', async () => {
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    const warn = screen.getByText('Nhân Viên Một tuần 1: lệch 40h (làm T7 nhưng không OFF chiều)');
    const hol = screen.getByRole('heading', { name: 'Ngày nghỉ lễ' });
    expect(hol.compareDocumentPosition(warn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: Làm việc' }));
    expect(
      screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: OFF CHIỀU, đã sửa' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Nhân Viên Một tuần 1: lệch 40h/)).not.toBeInTheDocument();
  });

  it('Công bố mở ConfirmDialog nêu số cảnh báo, xác nhận gọi publish(version)', async () => {
    const publish = vi
      .spyOn(apiClient.schedule, 'publish')
      .mockResolvedValue(view({ status: 'published', published: plan(), version: 4 }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    fireEvent.click(screen.getByRole('button', { name: 'Công bố' }));
    expect(dialog()).toHaveTextContent('Còn 1 cảnh báo');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Công bố' }));
    await waitFor(() => expect(publish).toHaveBeenCalledWith('2026-12', 3));
    // Nút Công bố đã tắt: focus sang nhãn trạng thái mới.
    await waitFor(() => expect(screen.getByText('Đã công bố')).toHaveFocus());
  });

  it('Lưu nháp xong: focus sang nhãn trạng thái', async () => {
    vi.spyOn(apiClient.schedule, 'saveDraft').mockResolvedValue(view({ version: 4 }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    fireEvent.click(screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: Làm việc' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => expect(screen.getByText('Chưa công bố')).toHaveFocus());
  });

  const p4 = (): SchedulePlan => {
    const p = plan();
    p.weeks = ['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25'].map((d) => isoDate(d));
    for (const x of p.people) x.weeks = [0, 1, 2, 3].map(() => ({ ...x.weeks[0]! }));
    return p;
  };
  const opt1 = () => within(dialog()).getByRole('radio', { name: /Từ tuần 1 tháng này/ });
  const opt2 = () => within(dialog()).getByRole('radio', { name: /Từ 2 tuần cuối tháng trước/ });

  it('Tính lại → Từ tuần 1: gửi nháp đang sửa (kể cả ô chưa lưu) và version, hiện nháp server trả', async () => {
    get.mockResolvedValue(view({ draft: p4(), hasPrev: true }));
    const back = p4();
    back.people[2]!.weeks[1] = { sat: true, pm: 0 };
    const recalc = vi
      .spyOn(apiClient.schedule, 'recalculate')
      .mockResolvedValue(view({ draft: back, version: 4, hasPrev: true }));
    const regen = vi.spyOn(apiClient.schedule, 'regenerate');
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    expect(screen.queryByRole('button', { name: 'Tạo lại' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: Làm việc' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tính lại' }));
    expect(within(dialog()).getByText('Tính lại lịch 12/2026')).toBeInTheDocument();
    expect(dialog()).toHaveTextContent('Giữ tuần 1, xếp lại tuần 2–4.');
    expect(dialog()).toHaveTextContent('Xếp lại cả tháng, nối tiếp lịch 11/2026.');
    expect(dialog()).toHaveTextContent('Chỉnh tay ở các tuần được tính lại sẽ mất.');
    expect(opt1()).toBeChecked();
    expect(opt2()).toBeEnabled();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Tính lại' }));
    await waitFor(() => expect(recalc).toHaveBeenCalledTimes(1));
    expect(regen).not.toHaveBeenCalled();
    const [month, sent, version] = recalc.mock.calls[0]!;
    expect(month).toBe('2026-12');
    expect(version).toBe(3);
    expect(sent.people[2]!.weeks[0]).toEqual({ sat: true, pm: 0 });
    expect(
      await screen.findByRole('button', { name: 'Nhân Viên Một, Thứ 3 08/12: OFF CHIỀU' }),
    ).toBeInTheDocument();
  });

  it('Tính lại → Từ 2 tuần cuối tháng trước → gọi regenerate', async () => {
    get.mockResolvedValue(view({ draft: p4(), hasPrev: true }));
    const recalc = vi.spyOn(apiClient.schedule, 'recalculate');
    const regen = vi
      .spyOn(apiClient.schedule, 'regenerate')
      .mockResolvedValue(view({ draft: p4(), version: 4, hasPrev: true }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    fireEvent.click(screen.getByRole('button', { name: 'Tính lại' }));
    fireEvent.click(opt2());
    expect(opt2()).toBeChecked();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Tính lại' }));
    await waitFor(() => expect(regen).toHaveBeenCalledWith('2026-12', 3));
    expect(recalc).not.toHaveBeenCalled();
  });

  it('hasPrev false → lựa chọn 2 bị tắt, có dòng "Tháng … chưa có lịch"', async () => {
    get.mockResolvedValue(view({ draft: p4(), hasPrev: false }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    fireEvent.click(screen.getByRole('button', { name: 'Tính lại' }));
    expect(opt2()).toBeDisabled();
    expect(opt1()).toBeChecked();
    expect(dialog()).toHaveTextContent('Tháng 11/2026 chưa có lịch');
  });

  it('Tháng 1 tuần: lựa chọn 1 tắt, chọn sẵn lựa chọn 2; không có tháng trước thì không có nút Tính lại', async () => {
    get.mockResolvedValue(view({ hasPrev: true }));
    const { unmount } = renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    fireEvent.click(screen.getByRole('button', { name: 'Tính lại' }));
    expect(opt1()).toBeDisabled();
    expect(opt2()).toBeChecked();
    unmount();
    get.mockResolvedValue(view({ hasPrev: false }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    expect(screen.queryByRole('button', { name: 'Tạo lại' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tính lại' })).not.toBeInTheDocument();
  });

  it('Lưu nháp lỗi 409 → hiện thông báo tải lại', async () => {
    vi.spyOn(apiClient.schedule, 'saveDraft').mockRejectedValue(
      new ApiError('CONFLICT', 409, 'Lịch vừa được sửa ở nơi khác, tải lại trang'),
    );
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    fireEvent.click(screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: Làm việc' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu nháp' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Lịch vừa được sửa ở nơi khác, tải lại trang',
    );
  });

  it('Trưởng phòng tháng chưa có lịch: tạo lịch, tháng đầu tiên có cảnh báo', async () => {
    get.mockResolvedValue(
      view({ status: 'none', draft: undefined, version: undefined, firstMonth: true }),
    );
    const create = vi.spyOn(apiClient.schedule, 'create').mockResolvedValue(view());
    renderWithUser(<ScheduleScreen />, HEAD);
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo lịch tháng 12/2026' }));
    expect(dialog()).toHaveTextContent(
      'Tháng đầu tiên: sau này không tạo được lịch các tháng trước tháng này.',
    );
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Tạo lịch' }));
    await waitFor(() => expect(create).toHaveBeenCalledWith('2026-12'));
    expect(await screen.findByRole('grid')).toBeInTheDocument();
  });

  it('có sửa chưa lưu thì beforeunload hỏi', async () => {
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: Làm việc' }));
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
  it('có sửa chưa lưu thì bấm link trong app hỏi trước khi rời trang', async () => {
    renderWithUser(
      <>
        <a href="/kpi">Báo cáo KPI</a>
        <ScheduleScreen />
      </>,
      HEAD,
    );
    await screen.findByRole('grid');
    const link = screen.getByRole('link', { name: 'Báo cáo KPI' });
    expect(fireEvent.click(link)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: Làm việc' }));
    expect(fireEvent.click(link)).toBe(false);
    expect(dialog()).toHaveTextContent('Lưu 1 ô đã sửa?');
  });

  it('Trưởng phòng: có khung Ngày nghỉ lễ; tuần có lễ không cảnh báo lệch 40h', async () => {
    get.mockResolvedValue(view({ holidays: [{ day: isoDate('2026-12-03'), name: 'Lễ A' }] }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    const hol = screen.getByRole('heading', { name: 'Ngày nghỉ lễ' });
    expect(hol.compareDocumentPosition(screen.getByRole('grid')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByLabelText('Cảnh báo lịch')).toBeNull();
    expect(screen.getByText('Lễ · Lễ A')).toBeTruthy();
  });

  it('khung Ngày nghỉ lễ đang mở thì đổi tháng vẫn mở', async () => {
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('grid');
    const panel = () => screen.getByRole('heading', { name: 'Ngày nghỉ lễ' }).closest('details')!;
    expect(panel().open).toBe(false);
    fireEvent.click(panel().querySelector('summary')!);
    await waitFor(() => expect(panel().open).toBe(true));
    const before = panel();
    fireEvent.click(screen.getByRole('button', { name: 'Tháng sau' }));
    await waitFor(() => expect(before.isConnected).toBe(false));
    await screen.findByRole('grid');
    expect(panel().open).toBe(true);
  });

  it('Nhân viên: không có khung Ngày nghỉ lễ', async () => {
    get.mockResolvedValue(view({ status: 'published', published: plan(), draft: undefined }));
    renderWithUser(<ScheduleScreen />, STAFF);
    await screen.findByRole('table');
    expect(screen.queryByRole('heading', { name: 'Ngày nghỉ lễ' })).toBeNull();
  });

  describe('Kế hoạch năm', () => {
    const hol = (day: string) => ({ day: isoDate(day), name: 'Lễ' });
    const open = async () => {
      renderWithUser(<ScheduleScreen />, HEAD);
      await screen.findByRole('grid');
      fireEvent.click(screen.getByRole('button', { name: 'Kế hoạch năm' }));
      return within(dialog());
    };

    it('chỉ Trưởng phòng thấy nút', async () => {
      get.mockResolvedValue(view({ status: 'published', published: plan(), draft: undefined }));
      for (const who of [MANAGER, STAFF]) {
        const { unmount } = renderWithUser(<ScheduleScreen />, who);
        await screen.findByRole('table');
        expect(screen.queryByRole('button', { name: 'Kế hoạch năm' })).toBeNull();
        unmount();
      }
      renderWithUser(<ScheduleScreen />, HEAD);
      await screen.findByRole('table');
      expect(screen.getByRole('button', { name: 'Kế hoạch năm' })).toBeTruthy();
    });

    it('mặc định năm sau; chưa có ngày lễ thì cảnh báo', async () => {
      const d = await open();
      expect((d.getByLabelText('Năm') as HTMLSelectElement).value).toBe('2027');
      expect(await d.findByText('Năm 2027 chưa có ngày lễ nào; bảng sẽ không có tuần nghỉ lễ.')).toBeTruthy();
      expect(apiClient.holidays.list).toHaveBeenCalledWith({ from: '2026-12-28', to: '2028-01-01' });
    });

    it('đổi năm nhanh: bỏ phản hồi cũ của năm không còn chọn', async () => {
      let late: (v: never[]) => void = () => {};
      vi.mocked(apiClient.holidays.list).mockImplementation(async (r) =>
        r.from === '2026-12-28'
          ? new Promise((res) => (late = res))
          : r.from === '2025-12-29'
            ? [hol('2026-01-01'), hol('2026-09-02')]
            : [],
      );
      const d = await open();
      fireEvent.change(d.getByLabelText('Năm'), { target: { value: '2026' } });
      expect(await d.findByText('Đã nhập 2 ngày lễ trong năm 2026.')).toBeTruthy();
      late([]);
      await new Promise((r) => setTimeout(r, 0));
      expect(d.queryByText(/Năm 2027 chưa có ngày lễ/)).toBeNull();
      expect(d.getByText('Đã nhập 2 ngày lễ trong năm 2026.')).toBeTruthy();
    });

    it('Tải Excel: tải năm đang chọn rồi đóng', async () => {
      const file = vi
        .spyOn(apiClient.schedule, 'yearPlanFile')
        .mockResolvedValue({ blob: new Blob(['x']), fileName: 'Ke-hoach-lich-lam-viec-2027.xlsx' });
      const saved = vi.spyOn(save, 'saveBlob').mockResolvedValue(undefined);
      const d = await open();
      fireEvent.click(d.getByRole('button', { name: 'Tải Excel' }));
      await waitFor(() => expect(screen.queryByRole('heading', { name: 'Kế hoạch năm' })).toBeNull());
      expect(file).toHaveBeenCalledWith(2027);
      expect(saved).toHaveBeenCalledWith(expect.any(Blob), 'Ke-hoach-lich-lam-viec-2027.xlsx');
    });

    it('ghi file lỗi: hiện lỗi, hộp thoại còn mở', async () => {
      vi.spyOn(apiClient.schedule, 'yearPlanFile').mockResolvedValue({ blob: new Blob(['x']), fileName: 'k.xlsx' });
      vi.spyOn(save, 'saveBlob').mockRejectedValue(new Error('Không ghi được file'));
      const d = await open();
      fireEvent.click(d.getByRole('button', { name: 'Tải Excel' }));
      expect(await d.findByRole('alert')).toHaveTextContent('Lỗi hệ thống, vui lòng thử lại');
      expect(screen.getByRole('heading', { name: 'Kế hoạch năm' })).toBeTruthy();
    });

    it('lỗi 403: hiện lỗi, hộp thoại còn mở', async () => {
      vi.spyOn(apiClient.schedule, 'yearPlanFile').mockRejectedValue(
        new ApiError('FORBIDDEN', 403, 'Chỉ Trưởng phòng được sửa lịch'),
      );
      const d = await open();
      fireEvent.click(d.getByRole('button', { name: 'Tải Excel' }));
      expect(await d.findByRole('alert')).toHaveTextContent('Chỉ Trưởng phòng được sửa lịch');
      expect(screen.getByRole('heading', { name: 'Kế hoạch năm' })).toBeTruthy();
    });
  });
});

it('tải lỗi: Thử lại tải lại lịch', async () => {
  get.mockRejectedValueOnce(LOAD_FAIL);
  renderWithUser(<ScheduleScreen />, HEAD);
  await expectRetry(() => screen.findByRole('grid'));
});

it('Kế hoạch năm: tải số ngày lễ lỗi, Thử lại tải lại', async () => {
  renderWithUser(<ScheduleScreen />, HEAD);
  await screen.findByRole('grid');
  vi.mocked(apiClient.holidays.list).mockRejectedValueOnce(LOAD_FAIL);
  fireEvent.click(screen.getByRole('button', { name: 'Kế hoạch năm' }));
  await expectRetry(() => screen.findByText(/Năm 2027 chưa có ngày lễ/));
});
