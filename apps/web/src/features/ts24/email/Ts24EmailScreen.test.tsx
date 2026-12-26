import type { CurrentUser, Ts24EmailExcelRow, Ts24EmailTemplate, Ts24Settings } from '@ts24-htkh/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../../lib/api-client';
import { renderWithUser } from '../../../test/render-with-user';
import { clearOdooOptions } from '../useOdooOptions';
import { Ts24EmailScreen } from './Ts24EmailScreen';
import { LOAD_FAIL, expectRetry } from '../../../test/retry';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const ME: CurrentUser = { id: 'u1', email: 'minh@ts24.vn', fullName: 'Nguyễn Minh', role: 'staff', teamId: null, avatarKey: null };
const P = (id: number, name: string) => ({ id, name });
const EMAIL: Ts24EmailTemplate = {
  ticketType: P(1, 'Thông báo'), tag: P(2, 'Hỗ trợ sử dụng'), team: P(3, 'Hỗ trợ kỹ thuật'),
  teamHead: null, user: null, subject: null, category: null, subCategory: null, manual: ['ticketType', 'tag', 'team'],
};
const auto = { abbrev: 'NM', emailTicketType: null, tag: EMAIL.tag, team: EMAIL.team };
const settings = (email: Ts24EmailTemplate | null): Ts24Settings => ({ auto, templates: { ticket: null, email } });
const LONG = 'x'.repeat(100);
const row = (line: number, mst: string, extra: Partial<Ts24EmailExcelRow> = {}): Ts24EmailExcelRow => ({
  line, mst, email: `a${line}@x.vn`, title: `Tiêu đề ${line}`, body: 'Ngắn', error: '',
  company: { name: `Cty ${mst}`, vat: mst }, contact: null, newContact: true, lookupError: '', ...extra,
});
const dialog = () => screen.getAllByRole('dialog', { hidden: true }).at(-1)!;

async function setup(rows: Ts24EmailExcelRow[], email: Ts24EmailTemplate | null = EMAIL) {
  vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(settings(email));
  vi.spyOn(apiClient.ts24, 'excelEmail').mockResolvedValue(rows);
  renderWithUser(<Ts24EmailScreen />, ME);
  if (!email || !rows.length) return;
  const input = await screen.findByLabelText('Chọn file');
  await waitFor(() => expect(input).toBeEnabled());
  fireEvent.change(input, { target: { files: [new File(['x'], 'a.xlsx')] } });
}

describe('Ts24EmailScreen', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    clearOdooOptions();
  });

  it('tiêu đề, mô tả và nhãn đúng chữ, không có Ngày áp dụng', async () => {
    await setup([row(2, '1')]);
    expect(await screen.findByRole('heading', { name: 'Gửi email thông báo từ Excel' })).toBeInTheDocument();
    expect(screen.getByText(/cột A MST, B Email nhận, C Tiêu đề \(tối đa 200 ký tự\), D Nội dung email thông báo/)).toBeInTheDocument();
    for (const t of ['Ticket Type', 'Tags']) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText('Ngày áp dụng')).toBeNull();
    expect(screen.queryByLabelText('Dòng nháp mỗi ticket')).toBeNull();
  });

  it('thiếu Template: câu chặn, không có nút gửi', async () => {
    await setup([], null);
    expect(await screen.findByText(/Vui lòng lưu Template Email thông báo \(Ticket Type, Team, Tags\) trước khi gửi email/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sửa template' })).toHaveAttribute('href', '/ts24/settings?tab=email');
    expect(screen.queryByRole('button', { name: /Tạo và gửi/ })).toBeNull();
  });

  it.each([
    ['Ticket Type', { ticketType: null }],
    ['Tags', { tag: null }],
  ])('template thiếu %s: câu chặn, không có nút gửi', async (_n, miss) => {
    await setup([], { ...EMAIL, ...miss } as Ts24EmailTemplate);
    expect(await screen.findByText(/Vui lòng lưu Template Email thông báo/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sửa template' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tạo và gửi/ })).toBeNull();
  });

  it('hộp xác nhận nêu các dòng có thể đã gửi trong 7 ngày qua', async () => {
    await setup([row(2, '1', { maybeSent: true }), row(3, '2')]);
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo và gửi 2 email' }));
    expect(dialog()).toHaveTextContent('Có thể đã gửi trong 7 ngày qua (cùng MST và Tiêu đề, vẫn gửi nếu bấm tiếp): dòng 2.');
  });

  it('khung lô đứng ngay trước bảng; hộp Dừng có nút Chạy tiếp; quy cách cột ở vùng thả file', async () => {
    await setup([row(2, '1'), row(3, '1', { dup: 2 })]);
    vi.spyOn(apiClient.ts24, 'sendEmail').mockReturnValue(new Promise(() => {}));
    expect(await screen.findByText('2 dòng · 2 hợp lệ (1 trùng) · 0 lỗi')).toHaveAttribute('role', 'status');
    expect(document.querySelector('.ts24-drop')).toHaveTextContent(/cột A MST, B Email nhận/);
    fireEvent.click(screen.getByRole('button', { name: 'Tạo và gửi 2 email' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Tạo và gửi 2 email' }));
    await waitFor(() => expect(document.querySelector('.ts24-running')).not.toBeNull());
    expect(document.querySelector('.ts24-running')!.nextElementSibling).toContainElement(screen.getByRole('table'));
    fireEvent.click(screen.getByRole('button', { name: 'Dừng' }));
    expect(within(dialog()).getByRole('button', { name: 'Chạy tiếp' })).toBeInTheDocument();
  });

  it('Tải file mẫu lỗi hiện thông báo', async () => {
    await setup([row(2, '1')]);
    vi.spyOn(apiClient.ts24, 'excelEmailTemplate').mockRejectedValue(new Error('x'));
    fireEvent.click(await screen.findByRole('button', { name: 'Tải file mẫu' }));
    expect(await screen.findByText('Không tạo được file mẫu, vui lòng thử lại')).toBeInTheDocument();
  });

  it('bảng hiện liên hệ; nội dung dài bấm mở và thu', async () => {
    await setup([row(2, '1', { contact: 'An', newContact: false }), row(3, '2', { body: LONG })]);
    expect(await screen.findByText('Liên hệ có sẵn: An')).toBeInTheDocument();
    expect(screen.getByText('Sẽ tạo liên hệ mới')).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: `${'x'.repeat(80)}…` });
    expect(btn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(btn);
    expect(screen.getByRole('button', { name: LONG })).toHaveAttribute('aria-expanded', 'true');
  });

  it('hộp xác nhận đúng chữ; Hủy không gửi', async () => {
    await setup([row(2, '1'), row(3, '1', { email: 'a2@x.vn', title: 'Tiêu đề 2', dup: 2 })]);
    const send = vi.spyOn(apiClient.ts24, 'sendEmail');
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo và gửi 2 email' }));
    const text = dialog().textContent ?? '';
    expect(text).toContain('Gửi email thông báo');
    expect(text).toContain('2 khách sẽ nhận mail (mỗi khách 2 mail: mail khởi tạo ticket và mail thông báo). Mail đã gửi không thu hồi được. Ticket sẽ được đóng sau khi gửi.');
    expect(text).toContain('Mỗi ticket thêm 1 dòng nháp vào Báo cáo.');
    expect(text).toContain('Sẽ tạo 1 liên hệ mới trên TS24 (tên là email, thuộc công ty có MST đó).');
    expect(text).toContain('Trùng MST, Email và Tiêu đề trong file (vẫn gửi):');
    expect(text).toContain('Dòng 3 (trùng dòng 2)');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Hủy' }));
    expect(send).not.toHaveBeenCalled();
  });
});

it('tải lỗi: Thử lại tải lại Template', async () => {
  vi.restoreAllMocks();
  vi.spyOn(apiClient.ts24, 'settings').mockRejectedValueOnce(LOAD_FAIL).mockResolvedValue(settings(EMAIL));
  renderWithUser(<Ts24EmailScreen />, ME);
  await expectRetry(() => screen.findByLabelText('Ticket Type'));
});
