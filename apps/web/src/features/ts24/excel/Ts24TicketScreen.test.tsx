import type { CurrentUser, Ts24ExcelRow, Ts24Settings, Ts24TicketTemplate } from '@ts24-htkh/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { TS24_CREATE_UNSURE_MSG } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../../lib/api-client';
import { renderWithUser } from '../../../test/render-with-user';
import { clearOdooOptions } from '../useOdooOptions';
import { Ts24TicketScreen } from './Ts24TicketScreen';
import { LOAD_FAIL, expectRetry } from '../../../test/retry';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const ME: CurrentUser = { id: 'u1', email: 'minh@ts24.vn', fullName: 'Nguyễn Minh', role: 'staff', teamId: null, avatarKey: null };
const P = (id: number, name: string) => ({ id, name });
const TICKET: Ts24TicketTemplate = {
  ticketType: P(1, 'Điện thoại HT (1000)'), tag: P(2, 'Hỗ trợ sử dụng'), team: P(3, 'Hỗ trợ kỹ thuật'),
  teamHead: null, user: null, subject: null, category: null, subCategory: null,
  manual: [], kenhCode: 'C', abbrev: 'NM', nhom: 'HT1', logNote: '{hoTen} {noiDung}',
};
const settings: Ts24Settings = {
  auto: { abbrev: 'NM', emailTicketType: null, tag: TICKET.tag, team: TICKET.team },
  templates: { ticket: TICKET, email: null },
};
const row = (line: number, mst: string, extra: Partial<Ts24ExcelRow> = {}): Ts24ExcelRow => ({
  line, mst, kenhCode: 'C', noiDung: `Nội dung ${line}`, error: '',
  partner: { id: Number(mst), name: `Cty ${mst}` }, candidates: [], lookupError: '', ...extra,
});
const dialog = () => screen.getAllByRole('dialog', { hidden: true }).at(-1)!;

async function setup(rows: Ts24ExcelRow[], extra?: React.ReactNode) {
  vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(settings);
  vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue(rows);
  renderWithUser(
    <>
      {extra}
      <Ts24TicketScreen />
    </>,
    ME,
  );
  const input = await screen.findByLabelText('Chọn file');
  await waitFor(() => expect(input).toBeEnabled());
  fireEvent.change(input, { target: { files: [new File(['x'], 'a.xlsx')] } });
}

describe('Ts24TicketScreen', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    clearOdooOptions();
  });

  it('nhãn nguyên văn và bảng hiện dòng trùng', async () => {
    await setup([row(2, '1'), row(3, '1', { dup: 2 })]);
    expect(await screen.findByText('Chờ — Trùng dòng 2')).toBeInTheDocument();
    for (const t of ['Ngày áp dụng', 'Dòng nháp mỗi ticket']) expect(screen.getByLabelText(t)).toBeInTheDocument();
    for (const t of ['Ticket Type', 'Tags']) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Tạo 2 ticket' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Tải file mẫu' })).toBeInTheDocument();
  });

  it('hộp xác nhận đúng chữ; Hủy không gọi createTicket', async () => {
    await setup([row(2, '1'), row(3, '1', { dup: 2 })]);
    const createTicket = vi.spyOn(apiClient.ts24, 'createTicket');
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo 2 ticket' }));
    const text = dialog().textContent ?? '';
    expect(within(dialog()).getByRole('heading', { name: 'Tạo 2 ticket trên TS24?' })).toBeInTheDocument();
    expect(within(dialog()).getByText('2 khách sẽ nhận email từ TS24. Không thu hồi được.')).toHaveClass('key');
    expect(text).toContain('Ticket đóng ngay sau khi tạo; mỗi ticket thêm 2 dòng nháp vào Báo cáo.');
    expect(text).toContain('Dòng 3 trùng MST, Kênh và Nội dung với dòng trước.');
    expect(text).not.toContain('Bỏ qua');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Hủy' }));
    expect(createTicket).not.toHaveBeenCalled();
  });

  const cands = [11, 12, 13].map((id) => ({ id, name: 'Cty A', vat: '1', email: `kh${id}@x.vn` }));

  it('nhiều khách trùng MST: đổi khách một dòng, dòng kia giữ khách thứ hai; hộp xác nhận nhắc kiểm tra', async () => {
    const many = { partner: P(12, 'Cty A'), candidates: cands };
    await setup([row(2, '1', many), row(3, '1', many), row(4, '4')]);
    const createTicket = vi.spyOn(apiClient.ts24, 'createTicket').mockResolvedValue({ odooId: 7, name: 'HT/7', warning: '', closed: true });
    fireEvent.change(await screen.findByRole('combobox', { name: 'Khách dòng 2' }), { target: { value: '11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo 3 ticket' }));
    expect(dialog()).toHaveTextContent('Dòng 2, 3 có nhiều khách trùng MST. Kiểm tra cột Khách trước khi tạo.');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Tạo 3 ticket' }));
    await waitFor(() => expect(createTicket).toHaveBeenCalledTimes(3));
    expect(createTicket.mock.calls.map(([i]) => i.partnerId)).toEqual([11, 12, 4]);
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Khách dòng 2' })).toBeDisabled());
  });

  it('hai dòng trùng nhưng chọn khách khác nhau: không báo trùng, không có nút bỏ; chọn lại cùng khách thì báo lại', async () => {
    const many = { partner: P(12, 'Cty A'), candidates: cands };
    await setup([row(2, '1', many), row(3, '1', { ...many, noiDung: 'Nội dung 2', dup: 2 })]);
    expect(await screen.findByText('Chờ — Trùng dòng 2')).toBeInTheDocument();
    const pick = (id: string) => fireEvent.change(screen.getByRole('combobox', { name: 'Khách dòng 3' }), { target: { value: id } });
    pick('11');
    expect(screen.queryByText(/Trùng dòng/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tạo 2 ticket' }));
    expect(dialog()).not.toHaveTextContent('trùng MST, Kênh và Nội dung');
    expect(within(dialog()).queryByRole('button', { name: /dòng trùng/ })).toBeNull();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Hủy' }));
    pick('12');
    expect(screen.getByText('Chờ — Trùng dòng 2')).toBeInTheDocument();
  });

  it('không có dòng chờ nào nhiều khách: hộp xác nhận không nhắc', async () => {
    await setup([row(2, '1'), row(3, '1', { error: 'Kênh sai', candidates: cands })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo 1 ticket' }));
    expect(dialog()).not.toHaveTextContent('nhiều khách trùng MST');
  });

  it('1 dòng nháp gửi draft.count 1 và tổng kết đúng', async () => {
    await setup([row(2, '1')]);
    const createTicket = vi.spyOn(apiClient.ts24, 'createTicket').mockResolvedValue({ odooId: 7, name: 'HT/7', warning: '', closed: true });
    fireEvent.change(await screen.findByLabelText('Dòng nháp mỗi ticket'), { target: { value: '1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo 1 ticket' }));
    expect(dialog().textContent).toContain('mỗi ticket thêm 1 dòng nháp vào Báo cáo.');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Tạo 1 ticket' }));
    await waitFor(() => expect(screen.getByText('Đã tạo 1 ticket').closest('p')).toHaveTextContent('Đã tạo 1 ticket, đóng 1, thêm 1 dòng nháp vào Báo cáo.'));
    expect(screen.queryByRole('group', { name: 'Lọc kết quả' })).toBeNull();
    expect(createTicket).toHaveBeenCalledWith(expect.objectContaining({ kind: 'excel', autoClose: true, draft: expect.objectContaining({ count: 1 }) }));
  });
});

it('có dòng hợp lệ mà chưa tạo được: nút khóa nêu lý do ngay cạnh', async () => {
  vi.restoreAllMocks();
  localStorage.clear();
  clearOdooOptions();
  await setup([row(2, '1')]);
  const button = await screen.findByRole('button', { name: 'Tạo 1 ticket' });
  expect(button).toBeEnabled();
  fireEvent.change(screen.getByLabelText('Ngày áp dụng'), { target: { value: '' } });
  expect(button).toBeDisabled();
  expect(button).toHaveAccessibleDescription('Chọn ngày trước.');
});

it('không có phiên TS24: nút Tạo nêu lý do', async () => {
  vi.restoreAllMocks();
  vi.spyOn(apiClient.ts24, 'settings').mockRejectedValue(LOAD_FAIL);
  renderWithUser(<Ts24TicketScreen />, ME);
  expect(await screen.findByRole('button', { name: 'Tạo ticket' })).toHaveAccessibleDescription(
    'Chưa đọc được Template từ TS24. Bấm Thử lại ở đầu trang để đăng nhập hoặc tải lại.',
  );
});

it('tải lỗi: Thử lại tải lại Template', async () => {
  vi.restoreAllMocks();
  vi.spyOn(apiClient.ts24, 'settings').mockRejectedValueOnce(LOAD_FAIL).mockResolvedValue(settings);
  renderWithUser(<Ts24TicketScreen />, ME);
  await expectRetry(() => screen.findByLabelText('Ticket Type'));
});

describe('Ts24TicketScreen: kết quả lô', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    clearOdooOptions();
  });
  const go = async (n: number) => {
    fireEvent.click(await screen.findByRole('button', { name: `Tạo ${n} ticket` }));
    fireEvent.click(within(dialog()).getByRole('button', { name: `Tạo ${n} ticket` }));
  };
  const lines = () => screen.getAllByRole('row').slice(1).map((r) => r.querySelector('.c-no')!.textContent);

  it('chip tách từng nhóm và lọc đúng dòng; dòng chưa rõ bảo kiểm tra trên TS24', async () => {
    await setup([row(2, '1'), row(3, '2'), row(4, '3'), row(5, '4', { error: 'Kênh sai' })]);
    vi.spyOn(apiClient.ts24, 'createTicket').mockImplementation(async (i) => {
      if (i.mst === '2') throw new TypeError('Failed to fetch');
      return { odooId: 1, name: `HT/${i.mst}`, warning: '', closed: i.mst === '1' };
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo 3 ticket' }));
    expect(dialog()).toHaveTextContent('Bỏ qua 1 dòng lỗi.');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Tạo 3 ticket' }));
    const chips = await screen.findByRole('group', { name: 'Lọc kết quả' });
    expect(within(chips).getAllByRole('button').map((b) => b.textContent)).toEqual(['Tất cả 4', 'Chưa rõ 1', 'Lỗi 1', 'Chưa đóng 1']);
    expect(screen.getByText(/Còn 3 dòng cần xem\./)).toBeInTheDocument();
    expect(screen.getByText(`? ${TS24_CREATE_UNSURE_MSG}`)).toBeInTheDocument();
    for (const [name, want] of [['Chưa rõ 1', ['3']], ['Lỗi 1', ['5']], ['Chưa đóng 1', ['4']], ['Tất cả 4', ['2', '3', '4', '5']]] as const) {
      fireEvent.click(within(chips).getByRole('button', { name }));
      expect(within(chips).getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
      expect(lines()).toEqual(want);
    }
  });

  it('đang chạy: focus vào khung; rời trang có nút Ở lại', async () => {
    await setup([row(2, '1')], <a href="/kpi">Báo cáo KPI</a>);
    vi.spyOn(apiClient.ts24, 'createTicket').mockReturnValue(new Promise(() => {}));
    await go(1);
    await waitFor(() => expect(document.querySelector('.ts24-running')).toHaveFocus());
    fireEvent.click(screen.getByRole('link', { name: 'Báo cáo KPI' }));
    expect(dialog()).toHaveTextContent('Rời trang?');
    expect(dialog()).not.toHaveTextContent('Vẫn rời?');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Ở lại' }));
    expect(screen.queryByText('Rời trang?')).toBeNull();
  });

  it('hết phiên giữa lô: hộp đăng nhập nói dòng còn chờ sẽ chạy tiếp', async () => {
    await setup([row(2, '1')]);
    vi.spyOn(apiClient.ts24, 'createTicket').mockRejectedValue(new ApiError('TS24_AUTH', 401, 'Hết phiên'));
    await go(1);
    expect(await screen.findByText(/dòng còn chờ sẽ chạy tiếp/)).toBeInTheDocument();
  });
});

describe('Ts24TicketScreen: kết quả sát bảng, trạng thái file', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    clearOdooOptions();
  });
  const status = (text: RegExp | string) => waitFor(() => expect(screen.getAllByRole('status').some((s) => (typeof text === 'string' ? s.textContent === text : text.test(s.textContent ?? '')))).toBe(true));

  it('khung lô đứng ngay trước bảng, sau form; đang chạy có tiến độ và nút Dừng, xong thì khung nhận focus', async () => {
    await setup([row(2, '1')]);
    let finish!: () => void;
    vi.spyOn(apiClient.ts24, 'createTicket').mockReturnValue(new Promise((r) => (finish = () => r({ odooId: 1, name: 'HT/1', warning: '', closed: true }))));
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo 1 ticket' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Tạo 1 ticket' }));
    await waitFor(() => expect(document.querySelector('.ts24-running')).not.toBeNull());
    const run = document.querySelector<HTMLElement>('.ts24-running')!;
    expect(run.nextElementSibling).toContainElement(screen.getByRole('table'));
    expect(document.querySelector('.ts24-card')!.compareDocumentPosition(run)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(run).getByRole('progressbar', { name: 'Tiến độ' })).toBeInTheDocument();
    fireEvent.click(within(run).getByRole('button', { name: 'Dừng' }));
    expect(within(dialog()).getByRole('button', { name: 'Chạy tiếp' })).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Chạy tiếp' }));
    finish();
    await waitFor(() => expect(document.querySelector('.ts24-result')).toHaveFocus());
    expect(document.querySelector('.ts24-result')!.nextElementSibling).toContainElement(screen.getByRole('table'));
  });

  it('đếm dòng nêu riêng dòng trùng và nằm trong role=status', async () => {
    await setup([row(2, '1'), row(3, '1', { dup: 2 }), row(4, '2', { error: 'Kênh sai' })]);
    await status('3 dòng · 2 hợp lệ (1 trùng) · 1 lỗi');
  });

  it('đang đọc file báo qua role=status', async () => {
    await setup([row(2, '1')]);
    vi.mocked(apiClient.ts24.excelTicket).mockReturnValue(new Promise(() => {}));
    await status('1 dòng · 1 hợp lệ · 0 lỗi');
    fireEvent.change(screen.getByLabelText('Chọn file'), { target: { files: [new File(['x'], 'b.xlsx')] } });
    await status('Đang đọc file…');
  });

  it('chưa nạp file: nút "Tạo ticket" kèm lý do; quy cách cột nằm trong vùng thả file', async () => {
    vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(settings);
    renderWithUser(<Ts24TicketScreen />, ME);
    const btn = await screen.findByRole('button', { name: 'Tạo ticket' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAccessibleDescription('Nạp file Excel trước');
    expect(screen.getByLabelText('Chọn file')).toHaveAccessibleDescription(/cột A MST, B Kênh tiếp nhận/);
    expect(document.querySelector('.ts24-drop')).toHaveTextContent(/cột A MST, B Kênh tiếp nhận/);
    expect(screen.getAllByText(/cột A MST/)).toHaveLength(1);
  });

  it('nạp file toàn dòng lỗi: nút "Tạo ticket" khóa, không bảo nạp file nữa', async () => {
    await setup([row(2, '1', { error: 'Kênh sai' })]);
    await status('1 dòng · 0 hợp lệ · 1 lỗi');
    const btn = screen.getByRole('button', { name: 'Tạo ticket' });
    expect(btn).toBeDisabled();
    expect(btn).not.toHaveAccessibleDescription();
  });
});

describe('Ts24TicketScreen: dòng trùng và lô trước', () => {
  const KEY = 'ts24-htkh:ts24-last-batch:u1';
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    clearOdooOptions();
  });
  const twelve = () => Array.from({ length: 12 }, (_, i) => (i >= 10 ? row(i + 2, '1', { dup: 2 }) : row(i + 2, String(i + 1))));
  const ask = async () => fireEvent.click(await screen.findByRole('button', { name: 'Tạo 12 ticket' }));
  const btn = (name: string) => within(dialog()).getByRole('button', { name });

  it('Bỏ 2 dòng trùng: hộp vẫn mở, số ticket cập nhật, hết nút phụ', async () => {
    await setup(twelve());
    await ask();
    btn('Bỏ 2 dòng trùng').focus();
    fireEvent.click(btn('Bỏ 2 dòng trùng'));
    expect(btn('Tạo 10 ticket')).toBeEnabled();
    expect(btn('Hủy')).toHaveFocus();
    expect(within(dialog()).getByText('10 khách sẽ nhận email từ TS24. Không thu hồi được.')).toBeInTheDocument();
    expect(within(dialog()).queryByRole('button', { name: /dòng trùng/ })).toBeNull();
  });

  it('không bấm Bỏ dòng trùng thì vẫn tạo đủ', async () => {
    await setup(twelve());
    const create = vi.spyOn(apiClient.ts24, 'createTicket').mockResolvedValue({ odooId: 1, name: 'HT/1', warning: '', closed: true });
    await ask();
    fireEvent.click(btn('Tạo 12 ticket'));
    await screen.findByText('Đã tạo 12 ticket');
    expect(create).toHaveBeenCalledTimes(12);
  });

  const old = (line: number, state: 'unknown' | 'err') => ({ line, mst: `M${line}`, khach: `Cty ${line}`, noiDung: `ND ${line}`, state, text: state === 'err' ? 'TS24 từ chối' : TS24_CREATE_UNSURE_MSG });

  it('lô trước còn dòng cần xem: chỉ xem, không gửi lại; bỏ danh sách phải xác nhận', async () => {
    localStorage.setItem(KEY, JSON.stringify({ b1: { at: '2026-12-22T02:41:00.000Z', rows: [old(4, 'unknown'), old(7, 'err'), old(9, 'err')] } }));
    vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(settings);
    renderWithUser(<Ts24TicketScreen />, ME);
    expect(await screen.findByText('Lô trước (22/12 09:41) còn 1 dòng chưa rõ, 2 dòng lỗi.')).toBeInTheDocument();
    expect(screen.getByText('Kiểm tra dòng chưa rõ trên TS24 trước khi tạo lại.')).toBeInTheDocument();
    expect(screen.queryByText(/Đừng nạp lại cả file/)).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Xem 3 dòng' }));
    const table = screen.getByRole('table', { name: 'Dòng cần xem của lô trước' });
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(within(table).getByText(`? ${TS24_CREATE_UNSURE_MSG}`)).toBeInTheDocument();
    expect(within(table).getAllByText('✗ TS24 từ chối')).toHaveLength(2);
    expect(within(table).queryByRole('button')).toBeNull();
    expect(screen.getByRole('button', { name: 'Tạo ticket' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Đã xử lý, bỏ danh sách' }));
    fireEvent.click(btn('Hủy'));
    expect(localStorage.getItem(KEY)).not.toBeNull();
    const drop = screen.getByRole('button', { name: 'Đã xử lý, bỏ danh sách' });
    drop.focus();
    fireEvent.click(drop);
    fireEvent.click(btn('Bỏ danh sách'));
    expect(localStorage.getItem(KEY)).toBeNull();
    await waitFor(() => expect(screen.queryByText(/Lô trước/)).toBeNull());
    await waitFor(() => expect(screen.getByLabelText('Chọn file')).toHaveFocus());
  });

  it('lô trước dừng giữa chừng: nói số dòng chưa gửi, dặn không nạp lại cả file', async () => {
    const old = (line: number, state: string) => ({ line, mst: '0101', khach: 'Cty', noiDung: 'ND', state, text: state === 'wait' ? 'Chưa gửi' : TS24_CREATE_UNSURE_MSG });
    localStorage.setItem(KEY, JSON.stringify({ b1: { at: '2026-12-22T02:41:00.000Z', rows: [old(4, 'unknown'), old(5, 'wait'), old(6, 'wait')] } }));
    vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(settings);
    renderWithUser(<Ts24TicketScreen />, ME);
    expect(await screen.findByText('Lô trước (22/12 09:41) còn 1 dòng chưa rõ, 2 dòng chưa gửi.')).toBeInTheDocument();
    expect(screen.getByText(/Đừng nạp lại cả file/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xem 3 dòng' }));
    expect(screen.getAllByText('Chưa gửi')).toHaveLength(2);
  });

  it('lô trước có dòng chưa gửi đủ dữ liệu: Nạp lại đưa vào danh sách, vẫn phải bấm Tạo', async () => {
    const old = (line: number, state: string) => ({
      line, mst: String(line), khach: 'Cty', noiDung: 'ND', state, text: 'x', ...(state === 'wait' && { send: { kenhCode: 'C', partner: P(line, 'Cty') } }),
    });
    localStorage.setItem(KEY, JSON.stringify({ b1: { at: '2026-12-22T02:41:00.000Z', rows: [old(4, 'unknown'), old(5, 'wait'), old(6, 'wait')] } }));
    vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(settings);
    const createTicket = vi.spyOn(apiClient.ts24, 'createTicket');
    renderWithUser(<Ts24TicketScreen />, ME);
    fireEvent.click(await screen.findByRole('button', { name: 'Nạp lại 2 dòng chưa gửi' }));
    expect(await screen.findByRole('button', { name: 'Tạo 2 ticket' })).toBeEnabled();
    expect([...document.querySelectorAll('td.c-no')].map((c) => c.textContent)).toEqual(['5', '6']);
    expect(screen.queryByRole('region', { name: 'Lô trước' })).toBeNull();
    await waitFor(() => expect(screen.getByLabelText('Chọn file')).toHaveFocus());
    expect(createTicket).not.toHaveBeenCalled();
  });
});
