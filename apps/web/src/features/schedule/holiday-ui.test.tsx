import { isoDate, type CurrentUser, type Holiday, type SchedulePlan } from '@ts24-htkh/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { HolidayPanel } from './HolidayPanel';
import { ScheduleTable } from './ScheduleTable';
import { WeekLine } from './WeekLine';
import { LOAD_FAIL, expectRetry } from '../../test/retry';

const HEAD: CurrentUser = {
  id: 'h',
  email: 'h@example.com',
  fullName: 'Trưởng Phòng',
  role: 'head',
  teamId: null,
  avatarKey: null,
};
const hol = (day: string, name: string): Holiday => ({ day: isoDate(day), name });

/** Tuần 01/12 – 05/12/2026: T6 04/12 và T7 05/12 là ngày lễ. */
const plan: SchedulePlan = {
  month: '2026-12',
  weeks: [isoDate('2026-12-04')],
  people: [
    {
      userId: 'v',
      name: 'Nhân Viên Một',
      role: 'staff',
      teamId: 't',
      teamName: 'Thuế',
      weeks: [{ sat: true, pm: 3 }],
    },
  ],
};
const HOLS = [hol('2026-12-04', 'Lễ A'), hol('2026-12-05', 'Lễ B')];
const dialog = () => screen.getAllByRole('dialog').at(-1)!;

beforeEach(() => vi.restoreAllMocks());

describe('ScheduleTable với ngày lễ', () => {
  it('ô T6 ngày lễ ghi Nghỉ lễ và không bấm được; ô T7 trùng lễ vẫn bấm được', () => {
    const onToggle = vi.fn();
    render(<ScheduleTable plan={plan} label="tháng 12/2026" holidays={HOLS} onToggle={onToggle} />);
    expect(screen.queryByRole('button', { name: /Thứ 6 04\/12/ })).toBeNull();
    fireEvent.click(screen.getByText('Nghỉ lễ'));
    expect(onToggle).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Thứ 7 05\/12/ }));
    expect(onToggle).toHaveBeenCalledWith('v', 0, 4);
  });

  it('đầu cột ghi Lễ · tên; tuần có lễ không đánh dấu lệch 40h', () => {
    const { container } = render(
      <ScheduleTable plan={plan} label="tháng 12/2026" holidays={HOLS} />,
    );
    expect(screen.getByText('Lễ · Lễ A')).toBeTruthy();
    expect(screen.getByText('Lễ · Lễ B')).toBeTruthy();
    expect(container.querySelector('td.bad')).toBeNull();
  });
});

describe('HolidayPanel', () => {
  it('gộp đợt; Bỏ mở hộp xác nhận có nhãn đợt rồi gọi API', async () => {
    const list = vi
      .spyOn(apiClient.holidays, 'list')
      .mockResolvedValue([hol('2027-09-02', 'Quốc khánh'), hol('2027-09-03', 'Quốc khánh')]);
    const remove = vi.spyOn(apiClient.holidays, 'remove').mockResolvedValue({ ok: true });
    const onChanged = vi.fn();
    renderWithUser(<HolidayPanel month="2027-04" onChanged={onChanged} />, HEAD);
    await screen.findByText('02/09 → 03/09/2027 · Quốc khánh (2 ngày)');
    expect(list).toHaveBeenCalledWith({ from: '2027-02-26', to: '2028-03-31' });
    fireEvent.click(screen.getByRole('button', { name: /^Bỏ/ }));
    expect(
      within(dialog()).getByText(/02\/09 → 03\/09\/2027 · Quốc khánh \(2 ngày\)/),
    ).toBeTruthy();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Bỏ ngày lễ' }));
    await waitFor(() =>
      expect(remove).toHaveBeenCalledWith({ from: '2027-09-02', to: '2027-09-03' }),
    );
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it('đợt vắt qua thứ Hai tuần đầu tháng hiện đủ và Bỏ cả đợt; đợt đã qua hẳn không hiện', async () => {
    vi.spyOn(apiClient.holidays, 'list').mockResolvedValue([
      hol('2027-03-01', 'Cũ'),
      hol('2027-03-27', 'Tết'),
      hol('2027-03-28', 'Tết'),
      hol('2027-03-29', 'Tết'),
    ]);
    const remove = vi.spyOn(apiClient.holidays, 'remove').mockResolvedValue({ ok: true });
    renderWithUser(<HolidayPanel month="2027-04" onChanged={vi.fn()} />, HEAD);
    await screen.findByText('27/03 → 29/03/2027 · Tết (3 ngày)');
    expect(screen.queryByText(/Cũ/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Bỏ/ }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Bỏ ngày lễ' }));
    await waitFor(() =>
      expect(remove).toHaveBeenCalledWith({ from: '2027-03-27', to: '2027-03-29' }),
    );
  });

  it('Thêm gửi {from,to,name}; lỗi 409 hiện đúng thông báo server', async () => {
    vi.spyOn(apiClient.holidays, 'list').mockResolvedValue([]);
    const add = vi
      .spyOn(apiClient.holidays, 'add')
      .mockRejectedValue(new ApiError('CONFLICT', 409, 'Ngày 02/09/2027 đã là ngày nghỉ'));
    renderWithUser(<HolidayPanel month="2027-04" onChanged={vi.fn()} />, HEAD);
    await screen.findByText('Chưa có ngày nghỉ lễ');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm' }));
    const form = dialog();
    fireEvent.change(within(form).getByLabelText('Từ ngày'), { target: { value: '2027-09-02' } });
    fireEvent.change(within(form).getByLabelText('Đến ngày (tùy chọn)'), {
      target: { value: '2027-09-03' },
    });
    fireEvent.change(within(form).getByLabelText('Tên ngày nghỉ'), {
      target: { value: 'Quốc khánh' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Thêm' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Thêm' }));
    await waitFor(() =>
      expect(add).toHaveBeenCalledWith({
        from: '2027-09-02',
        to: '2027-09-03',
        name: 'Quốc khánh',
      }),
    );
    expect(await screen.findByText('Ngày 02/09/2027 đã là ngày nghỉ')).toBeTruthy();
  });
});

describe('WeekLine', () => {
  it('có câu thì hiện Tuần này', async () => {
    vi.spyOn(apiClient.schedule, 'myWeek').mockResolvedValue('làm cả tuần, nghỉ T7 05/12');
    const { container } = render(<WeekLine />);
    await screen.findByText('làm cả tuần, nghỉ T7 05/12', { exact: false });
    expect(container.textContent).toBe('Tuần này: làm cả tuần, nghỉ T7 05/12');
  });

  it('null thì không hiện gì', async () => {
    const my = vi.spyOn(apiClient.schedule, 'myWeek').mockResolvedValue(null);
    const { container } = render(<WeekLine />);
    await waitFor(() => expect(my).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
});

it('HolidayPanel tải lỗi: Thử lại tải lại ngày lễ', async () => {
  vi.spyOn(apiClient.holidays, 'list').mockRejectedValueOnce(LOAD_FAIL).mockResolvedValue([]);
  renderWithUser(<HolidayPanel month="2027-04" onChanged={vi.fn()} />, HEAD);
  await expectRetry(() => screen.findByText('Chưa có ngày nghỉ lễ'));
});
