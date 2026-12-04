import { isoDate, type CurrentUser, type SchedulePlan, type ScheduleView } from '@ts24-htkh/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { ScheduleScreen } from './ScheduleScreen';

const user = (id: string, role: CurrentUser['role']): CurrentUser => ({
  id,
  email: `${id}@example.com`,
  fullName: id,
  role,
  teamId: null,
  avatarKey: null,
});
const HEAD = user('h', 'head');
const STAFF = user('s', 'staff');

/** Tuần 04/12/2026 (không cao điểm); Nhân Viên Một làm T7 nhưng chưa OFF chiều → 1 cảnh báo lệch 40h. */
const plan = (): SchedulePlan => ({
  month: '2026-12',
  weeks: [isoDate('2026-12-04')],
  people: [
    {
      userId: 'h',
      name: 'Trưởng Phòng',
      role: 'head',
      teamId: null,
      teamName: null,
      weeks: [{ sat: true, pm: 0 }],
    },
    {
      userId: 'm',
      name: 'Quản Lý',
      role: 'manager',
      teamId: 't',
      teamName: 'Thuế',
      weeks: [{ sat: true, pm: 1 }],
    },
    {
      userId: 'v',
      name: 'Nhân Viên Một',
      role: 'staff',
      teamId: 't',
      teamName: 'Thuế',
      weeks: [{ sat: true, pm: null }],
    },
  ],
});
const view = (over: Partial<ScheduleView> = {}): ScheduleView => ({
  month: '2026-12',
  status: 'draft',
  published: null,
  draft: plan(),
  version: 3,
  publishedAt: null,
  publishedByName: null,
  holidays: [],
  ...over,
});
const dialog = () => screen.getAllByRole('dialog').at(-1)!;
let get: MockInstance<typeof apiClient.schedule.get>;

beforeEach(() => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-02T03:00:00Z'));
  get = vi.spyOn(apiClient.schedule, 'get').mockResolvedValue(view());
  vi.spyOn(apiClient.schedule, 'myWeek').mockResolvedValue(null);
  vi.spyOn(apiClient.holidays, 'list').mockResolvedValue([]);
});
afterEach(() => vi.useRealTimers());

describe('ScheduleScreen', () => {
  it('mặc định tháng chứa hôm nay; ‹ › đổi tháng', async () => {
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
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

  it('Nhân viên: tháng chưa công bố → Tháng này chưa có lịch', async () => {
    get.mockResolvedValue(view({ draft: undefined, version: undefined }));
    renderWithUser(<ScheduleScreen />, STAFF);
    expect(await screen.findByText('Tháng này chưa có lịch')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('Trưởng phòng bấm ô T3 → OFF CHIỀU, cảnh báo biến mất', async () => {
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
    expect(
      screen.getByText('Nhân Viên Một tuần 1: lệch 40h (làm T7 nhưng không OFF chiều)'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: Làm việc' }));
    expect(
      screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: OFF CHIỀU' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Nhân Viên Một tuần 1: lệch 40h/)).not.toBeInTheDocument();
  });

  it('Công bố mở ConfirmDialog nêu số cảnh báo, xác nhận gọi publish(version)', async () => {
    const publish = vi
      .spyOn(apiClient.schedule, 'publish')
      .mockResolvedValue(view({ status: 'published', published: plan(), version: 4 }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'Công bố' }));
    expect(dialog()).toHaveTextContent('Còn 1 cảnh báo');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Công bố' }));
    await waitFor(() => expect(publish).toHaveBeenCalledWith('2026-12', 3));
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
    await screen.findByRole('table');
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
    await screen.findByRole('table');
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
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'Tính lại' }));
    expect(opt2()).toBeDisabled();
    expect(opt1()).toBeChecked();
    expect(dialog()).toHaveTextContent('Tháng 11/2026 chưa có lịch');
  });

  it('Tháng 1 tuần: lựa chọn 1 tắt, chọn sẵn lựa chọn 2; không có tháng trước thì không có nút Tính lại', async () => {
    get.mockResolvedValue(view({ hasPrev: true }));
    const { unmount } = renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'Tính lại' }));
    expect(opt1()).toBeDisabled();
    expect(opt2()).toBeChecked();
    unmount();
    get.mockResolvedValue(view({ hasPrev: false }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: 'Tạo lại' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tính lại' })).not.toBeInTheDocument();
  });

  it('Lưu nháp lỗi 409 → hiện thông báo tải lại', async () => {
    vi.spyOn(apiClient.schedule, 'saveDraft').mockRejectedValue(
      new ApiError('CONFLICT', 409, 'Lịch vừa được sửa ở nơi khác, tải lại trang'),
    );
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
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
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('có sửa chưa lưu thì beforeunload hỏi', async () => {
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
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
    await screen.findByRole('table');
    const link = screen.getByRole('link', { name: 'Báo cáo KPI' });
    expect(fireEvent.click(link)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Nhân Viên Một, Thứ 3 01/12: Làm việc' }));
    expect(fireEvent.click(link)).toBe(false);
    expect(dialog()).toHaveTextContent('Bỏ các ô đã sửa');
  });

  it('Trưởng phòng: có khung Ngày nghỉ lễ; tuần có lễ không cảnh báo lệch 40h', async () => {
    get.mockResolvedValue(view({ holidays: [{ day: isoDate('2026-12-03'), name: 'Lễ A' }] }));
    renderWithUser(<ScheduleScreen />, HEAD);
    await screen.findByRole('table');
    expect(screen.getByRole('heading', { name: 'Ngày nghỉ lễ' })).toBeTruthy();
    expect(screen.queryByLabelText('Cảnh báo lịch')).toBeNull();
    expect(screen.getByText('Lễ · Lễ A')).toBeTruthy();
  });

  it('Nhân viên: không có khung Ngày nghỉ lễ', async () => {
    get.mockResolvedValue(view({ status: 'published', published: plan(), draft: undefined }));
    renderWithUser(<ScheduleScreen />, STAFF);
    await screen.findByRole('table');
    expect(screen.queryByRole('heading', { name: 'Ngày nghỉ lễ' })).toBeNull();
  });
});
