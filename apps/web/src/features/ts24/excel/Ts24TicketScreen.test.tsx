import type { CurrentUser, Ts24ExcelRow, Ts24Settings, Ts24TicketTemplate } from '@ts24-htkh/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../../lib/api-client';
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

async function setup(rows: Ts24ExcelRow[]) {
  vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(settings);
  vi.spyOn(apiClient.ts24, 'excelTicket').mockResolvedValue(rows);
  renderWithUser(<Ts24TicketScreen />, ME);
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
    expect(text).toContain('Tạo ticket từ Excel');
    expect(text).toContain('Tạo 2 ticket trên TS24 (mỗi dòng 1 ticket)?');
    expect(text).toContain('Ticket sẽ được đóng ngay sau khi tạo.');
    expect(text).toContain('Trùng MST, Kênh và Nội dung trong file (vẫn tạo):');
    expect(text).toContain('Dòng 3');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Hủy' }));
    expect(createTicket).not.toHaveBeenCalled();
  });

  it('1 dòng nháp gửi draft.count 1 và tổng kết đúng', async () => {
    await setup([row(2, '1')]);
    const createTicket = vi.spyOn(apiClient.ts24, 'createTicket').mockResolvedValue({ odooId: 7, name: 'HT/7', warning: '', closed: true });
    fireEvent.change(await screen.findByLabelText('Dòng nháp mỗi ticket'), { target: { value: '1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo 1 ticket' }));
    expect(dialog().textContent).toContain('1 dòng nháp (chỉ hoàn thành)');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Tạo 1 ticket' }));
    expect(await screen.findByText('Đã tạo 1 ticket (đã đóng 1), thêm 1 dòng nháp vào Báo cáo; lỗi 0 dòng.')).toBeInTheDocument();
    expect(createTicket).toHaveBeenCalledWith(expect.objectContaining({ kind: 'excel', autoClose: true, draft: expect.objectContaining({ count: 1 }) }));
  });
});

it('tải lỗi: Thử lại tải lại Template', async () => {
  vi.restoreAllMocks();
  vi.spyOn(apiClient.ts24, 'settings').mockRejectedValueOnce(LOAD_FAIL).mockResolvedValue(settings);
  renderWithUser(<Ts24TicketScreen />, ME);
  await expectRetry(() => screen.findByLabelText('Ticket Type'));
});
