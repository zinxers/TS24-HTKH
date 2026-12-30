import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { EvaluationRow, EvaluationView } from '@ts24-htkh/shared';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { headView, managerView, row, S, SENT, team, user } from './evaluation.fixtures';
import { EvaluationScreen } from './EvaluationScreen';

vi.mock('next/navigation', () => {
  const router = { push: vi.fn() };
  return { useRouter: () => router };
});

const api = apiClient.evaluation;
const FRESH = { scores: S(), version: null };
const LOAD = 'Tải ĐG tháng trước';
const DONE = 'Đã điền đánh giá tháng 11/2026 cho 2 người. Kiểm tra rồi bấm Lưu.';
let get: MockInstance<typeof api.get>;
let save: MockInstance<typeof api.save>;
beforeEach(() => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-26T03:00:00Z'));
  get = vi.spyOn(api, 'get');
  save = vi.spyOn(api, 'save');
});
afterEach(() => vi.useRealTimers());

const button = (name: string) => screen.getByRole('button', { name });
const input = (name: string) => screen.getByRole('textbox', { name });
const type = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
const confirm = (name: string) => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
const noDialog = () => expect(screen.queryByRole('dialog')).toBeNull();

const thue = (over: Partial<EvaluationRow> = {}) =>
  managerView({ teams: [team('t1', 'Thuế', [row('m', 'Quản Lý Một', 'manager', over), row('a', 'An', 'staff', over)])] });
/** t1 đã gửi, t2 (Bình) chưa gửi. */
const halfSent = () =>
  headView({ status: 'scoring', teams: [headView().teams[0]!, team('t2', 'Hóa đơn', [row('b', 'Bình', 'staff', FRESH)])] });

const open = async (current: EvaluationView, previous: () => Promise<EvaluationView>) => {
  get.mockImplementation((m) => (m === '2026-12' ? Promise.resolve(current) : previous()));
  const r = renderWithUser(<EvaluationScreen />, current.head ? user('h', 'head') : user('m', 'manager'));
  await screen.findByRole('table');
  return r;
};

describe('Tải ĐG tháng trước', () => {
  it('bảng mới: điền ngay, không hỏi, chưa ghi hệ thống', async () => {
    await open(thue(FRESH), async () => managerView());
    fireEvent.click(button(LOAD));
    expect(await screen.findByText(DONE)).toBeInTheDocument();
    noDialog();
    expect(get).toHaveBeenLastCalledWith('2026-11');
    expect(input('CSAT, An')).toHaveValue('16');
    expect(save).not.toHaveBeenCalled();
    expect(button('Lưu')).toBeEnabled();
  });

  it('điền trùng số đã lưu: không nhắc bấm Lưu', async () => {
    await open(managerView(), async () => managerView());
    fireEvent.click(button(LOAD));
    await screen.findByRole('dialog');
    confirm('Tải và thay');
    expect(await screen.findByText(/Số trùng bảng đã lưu, không có gì phải lưu\./)).toBeInTheDocument();
    expect(screen.queryByText(DONE)).toBeNull();
    type('CSAT, An', '10');
    expect(screen.getByText(DONE)).toBeInTheDocument();
  });

  it('nêu tên người không có điểm tháng trước', async () => {
    await open(thue(FRESH), async () => managerView({ teams: [team('t1', 'Thuế', [row('m', 'Quản Lý Một', 'manager')])] }));
    fireEvent.click(button(LOAD));
    expect(await screen.findByText(/cho 1 người\. .* Không có điểm tháng trước: An\.$/)).toBeInTheDocument();
  });

  it('bảng đã lưu: hỏi trước; Hủy giữ nguyên, đồng ý mới thay', async () => {
    await open(managerView(), async () => thue({ scores: S(12.5) }));
    fireEvent.click(button(LOAD));
    const dialog = await screen.findByRole('dialog', { name: 'Thay bằng đánh giá tháng 11/2026?' });
    expect(dialog).toHaveTextContent(
      'Bảng tháng 12/2026 đã có dữ liệu. Điểm, Loại C và phần công việc sẽ bị thay. Chưa ghi vào hệ thống tới khi bấm Lưu.',
    );
    confirm('Hủy');
    await waitFor(noDialog);
    expect(input('CSAT, An')).toHaveValue('16');
    fireEvent.click(button(LOAD));
    await screen.findByRole('dialog');
    confirm('Tải và thay');
    expect(await screen.findByText(DONE)).toBeInTheDocument();
    expect(input('CSAT, An')).toHaveValue('12,5');
    expect(input('QA Audit, An')).toHaveValue('16');
    await waitFor(noDialog);
  });

  it('gõ điểm trong lúc đang tải: vẫn hỏi, số vừa gõ còn nguyên', async () => {
    let resolve!: (v: EvaluationView) => void;
    await open(thue(FRESH), () => new Promise((r) => (resolve = r)));
    fireEvent.click(button(LOAD));
    expect(button('Đang tải…')).toBeDisabled();
    expect(button('Tháng trước')).toBeDisabled();
    type('CSAT, An', '1');
    expect(button('Lưu')).toBeDisabled();
    await act(async () => resolve(managerView()));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(input('CSAT, An')).toHaveValue('1');
  });

  it('đang hỏi "chưa lưu" lúc tải xong: giữ hộp đó, không điền', async () => {
    let resolve!: (v: EvaluationView) => void;
    await open(thue(FRESH), () => new Promise((r) => (resolve = r)));
    type('CSAT, An', '1');
    fireEvent.click(button(LOAD));
    const link = document.body.appendChild(Object.assign(document.createElement('a'), { href: '/schedule' }));
    fireEvent.click(link);
    link.remove();
    expect(screen.getByRole('dialog', { name: 'Có thay đổi chưa lưu' })).toBeInTheDocument();
    await act(async () => resolve(managerView()));
    expect(screen.getByRole('dialog', { name: 'Có thay đổi chưa lưu' })).toBeInTheDocument();
    expect(input('CSAT, An')).toHaveValue('1');
    expect(input('CSAT, Quản Lý Một')).toHaveValue('');
  });

  it('nút bị khóa lúc tải làm mất focus: tải xong hoặc Hủy thì focus về nút', async () => {
    // jsdom giữ focus ở nút bị khóa, trình duyệt thật thì không: tự bỏ focus.
    const press = () => {
      button(LOAD).focus();
      fireEvent.click(button(LOAD));
      (document.activeElement as HTMLElement).blur();
    };
    await open(thue(FRESH), async () => managerView());
    press();
    await screen.findByText(DONE);
    await waitFor(() => expect(button(LOAD)).toHaveFocus());
    press();
    await screen.findByRole('dialog');
    confirm('Hủy');
    await waitFor(noDialog);
    expect(button(LOAD)).toHaveFocus();
  });

  it('đang gõ lúc tải xong thì focus ở lại ô đang gõ', async () => {
    let resolve!: (v: EvaluationView) => void;
    await open(thue(FRESH), () => new Promise((r) => (resolve = r)));
    fireEvent.click(button(LOAD));
    input('CSAT, An').focus();
    await act(async () => resolve(managerView()));
    expect(screen.getByText(DONE)).toBeInTheDocument();
    expect(input('CSAT, An')).toHaveFocus();
  });

  it('tháng trước chưa ai có điểm: chỉ báo, không hỏi', async () => {
    await open(managerView(), async () => thue(FRESH));
    fireEvent.click(button(LOAD));
    expect(await screen.findByText('Tháng 11/2026 chưa có đánh giá cho người nào trong bảng.')).toBeInTheDocument();
    noDialog();
    expect(input('CSAT, An')).toHaveValue('16');
  });

  it('tải lỗi: báo lỗi, ô giữ nguyên; 401 thì về đăng nhập', async () => {
    const previous = vi
      .fn<() => Promise<EvaluationView>>()
      .mockRejectedValueOnce(new ApiError('INTERNAL', 500, 'Lỗi hệ thống'))
      .mockRejectedValueOnce(new ApiError('AUTH', 401, 'Hết phiên'));
    const { value } = await open(managerView(), previous);
    fireEvent.click(button(LOAD));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(input('CSAT, An')).toHaveValue('16');
    expect(value.leave).not.toHaveBeenCalled();
    fireEvent.click(button(LOAD));
    await waitFor(() => expect(value.leave).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['Quản lý đã gửi', managerView({ teams: [{ ...managerView().teams[0]!, editable: false, submitted: SENT }] })],
    ['mọi team đã gửi', headView()],
    ['tháng đã duyệt', { ...halfSent(), status: 'changed' as const, approvedAt: SENT.at, approvedByName: 'H' }],
  ])('ẩn nút khi %s', async (_, view) => {
    await open(view, async () => managerView());
    expect(screen.queryByRole('button', { name: LOAD })).toBeNull();
  });

  it('Trưởng phòng: chỉ điền team chưa gửi', async () => {
    const prev = headView();
    prev.teams[0] = team('t1', 'Thuế', [row('a', 'An', 'staff', { scores: S(1) })]);
    await open(halfSent(), async () => prev);
    fireEvent.click(button(LOAD));
    await waitFor(() => expect(input('CSAT, Bình')).toHaveValue('20'));
    expect(input('CSAT, An')).toHaveValue('16');
  });

  it('lưu xong thì thông báo mất', async () => {
    save.mockResolvedValue(managerView());
    await open(thue(FRESH), async () => managerView());
    fireEvent.click(button(LOAD));
    await screen.findByText(DONE);
    fireEvent.click(button('Lưu'));
    confirm('Lưu');
    await waitFor(() => expect(screen.queryByText(DONE)).toBeNull());
    expect(save).toHaveBeenCalledTimes(1);
    await waitFor(noDialog);
  });

  it('đổi tháng thì thông báo mất', async () => {
    const empty = 'Tháng 11/2026 chưa có đánh giá cho người nào trong bảng.';
    await open(managerView(), async () => thue(FRESH));
    fireEvent.click(button(LOAD));
    await screen.findByText(empty);
    fireEvent.click(button('Tháng trước'));
    await waitFor(() => expect(screen.queryByText(empty)).toBeNull());
    await screen.findByRole('table');
  });

  it('bảng tháng 01 lấy tháng 12 năm trước', async () => {
    vi.setSystemTime(new Date('2027-01-20T03:00:00Z'));
    get.mockImplementation(async (m) => (m === '2027-01' ? thue(FRESH) : managerView()));
    renderWithUser(<EvaluationScreen />, user('m', 'manager'));
    await screen.findByRole('table');
    fireEvent.click(button(LOAD));
    expect(await screen.findByText(/Đã điền đánh giá tháng 12\/2026/)).toBeInTheDocument();
    expect(get).toHaveBeenLastCalledWith('2026-12');
  });
});
