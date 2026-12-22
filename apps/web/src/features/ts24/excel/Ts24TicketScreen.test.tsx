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
  partner: { id: Number(mst), name: `Cty ${mst}` }, lookupError: '', ...extra,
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
    await setup([row(2, '1'), row(3, '2', { dup: 2 })]);
    expect(await screen.findByText('Chờ — Trùng dòng 2')).toBeInTheDocument();
    for (const t of ['Ngày áp dụng', 'Dòng nháp mỗi ticket']) expect(screen.getByLabelText(t)).toBeInTheDocument();
    for (const t of ['Ticket Type', 'Tags']) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Tạo 2 ticket' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Tải file mẫu' })).toBeInTheDocument();
  });

  it('hộp xác nhận đúng chữ; Hủy không gọi createTicket', async () => {
    await setup([row(2, '1'), row(3, '2', { dup: 2 })]);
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
