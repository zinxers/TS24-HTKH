import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { expectRetry, LOAD_FAIL } from '../../test/retry';
import * as save from '../reports/saveBlob';
import { FULL, headView, managerView, row, S, SENT, team, user } from './evaluation.fixtures';
import { EvaluationScreen } from './EvaluationScreen';

vi.mock('next/navigation', () => {
  const router = { push: vi.fn() };
  return { useRouter: () => router };
});

const api = apiClient.evaluation;
let get: MockInstance<typeof api.get>;
beforeEach(() => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-26T03:00:00Z'));
  get = vi.spyOn(api, 'get').mockResolvedValue(managerView());
});
afterEach(() => vi.useRealTimers());

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const noButton = (name: string | RegExp) => expect(screen.queryByRole('button', { name })).toBeNull();
const input = (name: string) => screen.getByRole('textbox', { name });
const type = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
const rowOf = (name: string | RegExp) => screen.getByRole('rowheader', { name }).closest('tr')!;
const confirm = (name: string) => fireEvent.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name }));

const asManager = async (view = managerView()) => {
  get.mockResolvedValue(view);
  renderWithUser(<EvaluationScreen />, user('m', 'manager'));
  await screen.findByRole('table');
};
const asHead = async (view = headView()) => {
  get.mockResolvedValue(view);
  renderWithUser(<EvaluationScreen />, user('h', 'head'));
  await screen.findByRole('table');
};

describe('Phó Trưởng phòng', () => {
  it('mở tháng vừa kết thúc, thấy team mình, không có phần của Trưởng phòng', async () => {
    await asManager();
    expect(get).toHaveBeenCalledWith('2026-12');
    expect(rowOf(/^An/)).toBeInTheDocument();
    expect(screen.queryByText('Trung bình phòng')).toBeNull();
    for (const name of [/^Duyệt/, /Tải Excel/, /Thêm người/]) noButton(name);
  });

  it('sửa điểm thì điểm nhóm, tổng, xếp loại đổi ngay', async () => {
    await asManager();
    expect(rowOf(/^An/)).toHaveTextContent('84');
    type('CSAT, An', '17,5');
    const r = rowOf(/^An/);
    expect(within(r).getByText('33,5')).toBeInTheDocument();
    expect(within(r).getByText('85,5')).toBeInTheDocument();
    expect(within(r).getByText('Loại A')).toBeInTheDocument();
  });

  it('chỉ khung 70 đến dưới 85 chọn được Loại B, Loại C; chưa đủ điểm thì chưa xếp loại', async () => {
    await asManager();
    const pick = screen.getByRole('combobox', { name: 'Xếp loại, An' });
    expect(within(pick).getAllByRole('option').map((o) => o.textContent)).toEqual(['Loại B', 'Loại C']);
    fireEvent.change(pick, { target: { value: 'C' } });
    expect(pick).toHaveValue('C');
    type('CSAT, An', '0');
    expect(screen.queryByRole('combobox', { name: 'Xếp loại, An' })).toBeNull();
    expect(within(rowOf(/^An/)).getByText('Loại D')).toBeInTheDocument();
    type('CSAT, An', '');
    expect(rowOf(/^An/)).not.toHaveTextContent('Loại');
  });

  it('ô sai báo tại ô và không lưu được', async () => {
    await asManager();
    type('CSAT, An', '21');
    expect(input('CSAT, An')).toBeInvalid();
    expect(input('CSAT, An')).toHaveAccessibleDescription('0–20');
    expect(button('Lưu')).toBeDisabled();
  });

  it('Lưu qua hộp xác nhận mới gọi API; còn sửa thì chưa gửi được', async () => {
    const saveApi = vi.spyOn(api, 'save').mockResolvedValue(managerView());
    await asManager();
    expect(button('Lưu')).toBeDisabled();
    expect(button('Gửi Trưởng phòng')).toBeEnabled();
    type('CSAT, An', '10');
    expect(button('Gửi Trưởng phòng')).toBeDisabled();
    expect(screen.getByText('Lưu trước khi gửi')).toBeInTheDocument();
    fireEvent.click(button('Lưu'));
    expect(saveApi).not.toHaveBeenCalled();
    confirm('Lưu');
    await waitFor(() =>
      expect(saveApi).toHaveBeenCalledWith('2026-12', [expect.objectContaining({ userId: 'a', scores: { ...FULL, csat: 10 } })]),
    );
    await waitFor(() => expect(button('Gửi Trưởng phòng')).toBeEnabled());
  });

  it('lưu xong nhãn trạng thái nhận focus và ghi "Đã lưu"; sửa tiếp thì hết', async () => {
    vi.spyOn(api, 'save').mockResolvedValue(managerView());
    await asManager();
    const status = screen.getByText('Đang chấm, chưa gửi');
    type('CSAT, An', '10');
    fireEvent.click(button('Lưu'));
    confirm('Lưu');
    await waitFor(() => expect(status).toHaveFocus());
    expect(status).toHaveTextContent('Đang chấm, chưa gửi · Đã lưu');
    type('CSAT, An', '11');
    expect(status).not.toHaveTextContent('Đã lưu');
  });

  it('đổi tháng hoặc gửi thì hết "Đã lưu"', async () => {
    vi.spyOn(api, 'save').mockResolvedValue(managerView());
    vi.spyOn(api, 'submit').mockResolvedValue(managerView());
    await asManager();
    const saveOnce = async () => {
      type('CSAT, An', '10');
      fireEvent.click(button('Lưu'));
      confirm('Lưu');
      await screen.findByText(/Đã lưu/);
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };
    await saveOnce();
    fireEvent.click(button('Tháng trước'));
    await screen.findByRole('table', { name: /11\/2026/ });
    expect(screen.queryByText(/Đã lưu/)).toBeNull();
    await saveOnce();
    fireEvent.click(button('Gửi Trưởng phòng'));
    confirm('Gửi');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText(/Đã lưu/)).toBeNull();
  });

  it('nhãn cột trong ô: đọc được ở ô chỉ hiện số, ẩn ở ô nhập vì ô nhập đã có tên', async () => {
    await asManager(managerView({ teams: [{ ...managerView().teams[0]!, editable: false, submitted: SENT }] }));
    const labels = (r: HTMLElement) => [...r.querySelectorAll('.ev-lab')];
    expect(labels(rowOf(/^An/)).every((l) => !l.hasAttribute('aria-hidden'))).toBe(true);
    cleanup();
    await asManager();
    const hidden = labels(rowOf(/^An/)).filter((l) => l.getAttribute('aria-hidden') === 'true');
    expect(hidden).toHaveLength(9); // 8 ô điểm và ô chọn xếp loại
  });

  it('nhãn điểm nhóm nêu tên nhóm và điểm tối đa', async () => {
    await asManager();
    const sums = [...rowOf(/^An/).querySelectorAll('.ev-sum .ev-lab')].map((l) => l.textContent);
    expect(sums).toEqual(['Điểm nhóm Chất lượng hỗ trợ /40', 'Điểm nhóm Năng suất, tiến độ /35', 'Điểm nhóm Ticket, quy trình /25']);
  });

  it('gửi xong thì chỉ xem', async () => {
    const submit = vi.spyOn(api, 'submit').mockResolvedValue(
      managerView({ teams: [{ ...managerView().teams[0]!, editable: false, submitted: SENT }] }),
    );
    await asManager();
    fireEvent.click(button('Gửi Trưởng phòng'));
    confirm('Gửi');
    expect(await screen.findByText('Đã gửi Trưởng phòng')).toBeInTheDocument();
    expect(submit).toHaveBeenCalledWith('2026-12', 't1');
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    noButton('Lưu');
  });

  it('409 khi lưu: báo lỗi, giữ số vừa gõ, lấy version mới rồi lưu lại được', async () => {
    const saveApi = vi
      .spyOn(api, 'save')
      .mockRejectedValueOnce(new ApiError('CONFLICT', 409, 'Bảng vừa được sửa ở nơi khác'))
      .mockResolvedValue(managerView());
    await asManager();
    type('CSAT, An', '10');
    get.mockResolvedValue(managerView({ teams: [team('t1', 'Thuế', [row('a', 'An', 'staff', { version: 7 })])] }));
    fireEvent.click(button('Lưu'));
    confirm('Lưu');
    expect(await screen.findByRole('alert')).toHaveTextContent('Số bạn đang gõ vẫn còn');
    expect(input('CSAT, An')).toHaveValue('10');
    fireEvent.click(button('Lưu'));
    confirm('Lưu');
    await waitFor(() => expect(saveApi).toHaveBeenLastCalledWith('2026-12', [expect.objectContaining({ version: 7 })]));
  });

  it('người rời team khi đang chấm: nêu tên, giữ số của người khác, lưu lại được', async () => {
    const saveApi = vi
      .spyOn(api, 'save')
      .mockRejectedValueOnce(new ApiError('FORBIDDEN', 403, 'Người này không có trong bảng bạn được chấm'))
      .mockResolvedValue(managerView());
    await asManager();
    type('CSAT, An', '10');
    type('CSAT, Quản Lý Một', '11');
    get.mockResolvedValue(managerView({ teams: [team('t1', 'Thuế', [row('m', 'Quản Lý Một', 'manager')])] }));
    fireEvent.click(button('Lưu'));
    confirm('Lưu');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không còn trong bảng nên số vừa gõ không được lưu: An.');
    expect(alert).toHaveTextContent('Số bạn đang gõ cho người khác vẫn còn');
    expect(alert).not.toHaveTextContent('sửa ở nơi khác');
    expect(input('CSAT, Quản Lý Một')).toHaveValue('11');
    fireEvent.click(button('Lưu'));
    confirm('Lưu');
    await waitFor(() => expect(saveApi).toHaveBeenLastCalledWith('2026-12', [expect.objectContaining({ userId: 'm' })]));
  });

  it('chỉ sửa đúng người đã rời team: không hứa còn số đang gõ', async () => {
    vi.spyOn(api, 'save').mockRejectedValue(new ApiError('FORBIDDEN', 403, 'x'));
    await asManager();
    type('CSAT, An', '10');
    get.mockResolvedValue(managerView({ teams: [team('t1', 'Thuế', [row('m', 'Quản Lý Một', 'manager')])] }));
    fireEvent.click(button('Lưu'));
    confirm('Lưu');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không còn trong bảng nên số vừa gõ không được lưu: An.');
    expect(alert).not.toHaveTextContent('vẫn còn');
  });

  it('có người rời team mà bảng cũng đã khóa sửa: báo đã khóa, không hứa lưu lại được', async () => {
    vi.spyOn(api, 'save').mockRejectedValue(new ApiError('FORBIDDEN', 403, 'x'));
    await asManager();
    type('CSAT, An', '10');
    type('CSAT, Quản Lý Một', '11');
    get.mockResolvedValue(
      managerView({ teams: [team('t1', 'Thuế', [row('m', 'Quản Lý Một', 'manager')], { editable: false, submitted: SENT })] }),
    );
    fireEvent.click(button('Lưu'));
    confirm('Lưu');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Bảng đã khóa sửa, chỉ Trưởng phòng sửa được');
    expect(alert).not.toHaveTextContent('vẫn còn');
    expect(input('CSAT, Quản Lý Một')).toHaveValue('11');
  });

  it('403 mà không ai rời bảng: giữ nguyên lý do của API và số đang gõ', async () => {
    vi.spyOn(api, 'save').mockRejectedValue(new ApiError('FORBIDDEN', 403, 'Bảng đã gửi, chỉ Trưởng phòng sửa được'));
    await asManager();
    type('CSAT, An', '10');
    fireEvent.click(button('Lưu'));
    confirm('Lưu');
    expect(await screen.findByRole('alert')).toHaveTextContent('Bảng đã gửi, chỉ Trưởng phòng sửa được');
    expect(input('CSAT, An')).toHaveValue('10');
  });

  it('phần công việc và "không đánh giá" nằm trong hàng mở ra', async () => {
    await asManager();
    const toggle = button('Công việc: An');
    fireEvent.click(toggle);
    expect(toggle).toHaveAccessibleName('Đóng công việc: An'); // chứa chữ đang hiện trên nút
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    type('Yêu cầu minh chứng và công việc của An', 'Trực chat');
    fireEvent.click(screen.getByRole('checkbox', { name: /Không đánh giá tháng này/ }));
    expect(rowOf(/^An/)).toHaveTextContent('Không đánh giá');
    expect(button('Lưu')).toBeEnabled();
  });
});

describe('Trưởng phòng', () => {
  it('dòng của mình và Trung bình phòng tính theo số đang gõ, bỏ người không đánh giá', async () => {
    await asHead();
    const avg = () => rowOf('Trung bình phòng');
    expect(avg()).toHaveTextContent('89,3'); // (84 + 84 + 100) / 3
    type('CSAT, Bình', '14');
    expect(avg()).toHaveTextContent('87,3');
    expect(rowOf(/^Trưởng Phòng/)).toHaveTextContent('87,3');
    fireEvent.click(button('Công việc: Bình'));
    fireEvent.click(screen.getByRole('checkbox', { name: /Không đánh giá tháng này/ }));
    expect(avg()).toHaveTextContent('84');
    expect(avg()).not.toHaveTextContent('87,3');
  });

  it.each([
    ['scoring', 'Duyệt', false],
    ['ready', 'Duyệt', true],
    ['approved', 'Duyệt lại', true],
    ['changed', 'Duyệt lại', true],
  ] as const)('trạng thái %s: nút %s bật = %s', async (status, name, on) => {
    const done = status === 'approved' || status === 'changed';
    await asHead(headView({ status, approvedAt: done ? '2026-12-25T09:20:00.000Z' : null, approvedByName: done ? 'H' : null }));
    if (on) expect(button(name)).toBeEnabled();
    else expect(button(name)).toBeDisabled();
    if (!on) return;
    type('CSAT, An', '1');
    expect(button(name)).toBeDisabled();
  });

  it('Duyệt gửi version đang xem', async () => {
    const approve = vi.spyOn(api, 'approve').mockResolvedValue(headView({ status: 'approved', approvedAt: '2026-12-26T03:00:00.000Z' }));
    await asHead();
    fireEvent.click(button('Duyệt'));
    expect(approve).not.toHaveBeenCalled();
    confirm('Duyệt');
    await waitFor(() => expect(approve).toHaveBeenCalledWith('2026-12', 5));
    expect(await screen.findByText('Đã duyệt')).toBeInTheDocument();
  });

  it('409 khi duyệt: tải lại bảng để xem chỗ mới', async () => {
    vi.spyOn(api, 'approve').mockRejectedValue(new ApiError('CONFLICT', 409, 'x'));
    await asHead();
    get.mockResolvedValue(headView({ version: 6, teams: [team('t1', 'Thuế', [row('a', 'An', 'staff', { scores: S(1) })], { submitted: SENT })] }));
    fireEvent.click(button('Duyệt'));
    confirm('Duyệt');
    expect(await screen.findByRole('alert')).toHaveTextContent('Bảng vừa được sửa ở nơi khác');
    expect(input('CSAT, An')).toHaveValue('1');
  });

  it('cảnh báo người chưa có Mã NV, không tính người không đánh giá', async () => {
    const t = team('t1', 'Thuế', [
      row('a', 'An', 'staff', { employeeCode: null }),
      row('b', 'Bình', 'staff', { employeeCode: null, excluded: true }),
    ]);
    await asHead(headView({ teams: [t] }));
    expect(screen.getByText(/^1 người chưa có Mã NV/)).toBeInTheDocument();
  });

  it('tải Excel chỉ khi đã có bản duyệt', async () => {
    await asHead();
    noButton(/Tải Excel/);
  });

  it('tải Excel gọi saveBlob', async () => {
    const saveBlob = vi.spyOn(save, 'saveBlob').mockResolvedValue(undefined);
    const blob = new Blob(['x']);
    vi.spyOn(api, 'file').mockResolvedValue({ blob, fileName: 'a.xlsx' });
    await asHead(headView({ status: 'changed', approvedAt: '2026-12-25T09:20:00.000Z', approvedByName: 'Trưởng Phòng' }));
    fireEvent.click(button('Tải Excel bản đã duyệt'));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(blob, 'a.xlsx'));
  });

  it('Gửi thay từng team chưa gửi; team không có ai thì không nhắc', async () => {
    const submit = vi.spyOn(api, 'submit').mockResolvedValue(headView());
    const v = headView({ status: 'scoring' });
    await asHead({ ...v, teams: [v.teams[0]!, { ...v.teams[1]!, submitted: null }, team('t3', 'Trống', [])] });
    expect(screen.getByText(/Nhóm 1 đã gửi 24\/12/)).toBeInTheDocument();
    expect(screen.queryByText(/Nhóm 3/)).toBeNull();
    noButton('Gửi thay Nhóm 1');
    fireEvent.click(button('Gửi thay Nhóm 2'));
    confirm('Gửi thay');
    await waitFor(() => expect(submit).toHaveBeenCalledWith('2026-12', 't2'));
  });

  it('Thêm người chỉ hiện khi có người thêm được; chọn rồi xác nhận', async () => {
    const add = vi.spyOn(api, 'addPerson').mockResolvedValue(headView());
    await asHead(headView({ candidates: [{ userId: 'c', fullName: 'Chi', teamId: 't1', teamName: 'Thuế' }] }));
    fireEvent.click(button('Thêm người'));
    expect(screen.getByRole('option', { name: 'Chi (Thuế)' })).toBeInTheDocument();
    confirm('Tiếp tục');
    expect(add).not.toHaveBeenCalled();
    confirm('Thêm');
    await waitFor(() => expect(add).toHaveBeenCalledWith('2026-12', 'c'));
    await waitFor(() => noButton('Thêm người'));
  });
});

describe('chung', () => {
  it('Nhân viên mở thẳng URL: báo lỗi quyền, không có bảng', async () => {
    get.mockRejectedValue(new ApiError('FORBIDDEN', 403, 'Bạn không có quyền xem đánh giá nhân viên'));
    renderWithUser(<EvaluationScreen />, user('s', 'staff'));
    expect(await screen.findByRole('alert')).toHaveTextContent('không có quyền');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('tháng sau bị khóa khi tháng kế chưa bắt đầu', async () => {
    await asManager();
    fireEvent.click(button('Tháng sau'));
    await waitFor(() => expect(get).toHaveBeenLastCalledWith('2027-01')); // 16/12 → 15/01 đang chạy
    expect(button('Tháng sau')).toBeDisabled();
  });

  it('đổi tháng khi chưa lưu thì hỏi; bỏ thay đổi thì đi tiếp', async () => {
    await asManager();
    type('CSAT, An', '10');
    fireEvent.click(button('Tháng trước'));
    expect(get).toHaveBeenCalledTimes(1);
    confirm('Bỏ thay đổi');
    await waitFor(() => expect(get).toHaveBeenLastCalledWith('2026-11'));
  });

  it('rời trang khi chưa lưu thì trình duyệt hỏi', async () => {
    await asManager();
    const leave = () => {
      const e = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(leave()).toBe(false);
    type('CSAT, An', '10');
    expect(leave()).toBe(true);
  });

  it('tải lỗi thì có Thử lại', async () => {
    get.mockRejectedValueOnce(LOAD_FAIL).mockResolvedValue(managerView());
    renderWithUser(<EvaluationScreen />, user('m', 'manager'));
    await expectRetry(() => screen.findByRole('table'));
  });
});
