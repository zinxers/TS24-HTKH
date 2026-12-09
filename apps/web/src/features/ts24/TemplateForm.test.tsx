import { TS24_LOG_NOTE_DEFAULT, type Ts24EmailTemplate, type Ts24Settings, type Ts24TemplateKind, type Ts24TicketTemplate } from '@ts24-htkh/shared';
import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { TemplateForm, templateDraft } from './TemplateForm';
import { clearOdooOptions } from './useOdooOptions';

type Draft = Ts24TicketTemplate | Ts24EmailTemplate;
const P = (id: number, name: string) => ({ id, name });
const PICK_LABELS = ['Ticket Type', 'Team', 'Team Head', 'Assigned User', 'Ticket Subject Type', 'Category', 'Sub Category', 'Tags'];
const SETTINGS: Ts24Settings = {
  auto: {
    abbrev: 'NVAN',
    emailTicketType: P(9, 'Email HT (1500)'),
    team: P(3, 'Hỗ trợ kỹ thuật'),
    teamHead: P(20, 'Trần Thị B'),
    user: P(21, 'Nguyễn Văn An'),
    subject: P(4, 'iBHXH | Bảo hiểm xã hội điện tử'),
    category: P(5, 'Hỗ trợ'),
    subCategory: P(6, 'Hỗ trợ kỹ thuật'),
  },
  templates: { ticket: null, email: null },
};

function Host({ kind, onSave, settings = SETTINGS }: { kind: Ts24TemplateKind; onSave: (t: Draft) => void; settings?: Ts24Settings }) {
  const [value, setValue] = useState(() => templateDraft(kind, settings));
  return <TemplateForm kind={kind} settings={settings} value={value} onChange={setValue} onSave={onSave} onAuthLost={vi.fn()} />;
}
function setup(kind: Ts24TemplateKind = 'ticket', settings?: Ts24Settings) {
  const onSave = vi.fn();
  const r = render(<Host kind={kind} onSave={onSave} settings={settings} />);
  return { ...r, onSave };
}
const fieldOf = (label: string) => screen.getByLabelText(label).closest('.ts24-f') as HTMLElement;
const labelsOf = (c: HTMLElement) => [...c.querySelectorAll('label')].map((l) => l.textContent!);
async function pick(label: string, name: string) {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(await screen.findByRole('option', { name }));
}

describe('TemplateForm', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearOdooOptions();
  });

  it('nhãn tiếng Anh nguyên văn, đúng thứ tự form Odoo; đủ mục tab Ticket', () => {
    const { container } = setup();
    expect(labelsOf(container).filter((l) => PICK_LABELS.includes(l))).toEqual(PICK_LABELS);
    for (const h of ['Tiêu đề', 'Thông tin ticket trên TS24', 'Dòng nháp ở màn Báo cáo — mỗi ticket thêm 2 dòng', 'Log note'])
      expect(screen.getByRole('heading', { name: h })).toBeInTheDocument();
    for (const l of ['Điền nhanh từ một ticket có sẵn:', 'Kênh tiếp nhận mặc định', 'Tên viết tắt', 'Xem trước tiêu đề', 'Dòng 1 · Kênh tiếp nhận', 'Dòng 2 · Kênh hoàn thành', 'Phân loại Ticket', 'Nhóm'])
      expect(screen.getByLabelText(l)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'C · Chat Nhận thông tin' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'PI · PI Nhận thông tin' })).toBeInTheDocument();
    expect(screen.getByLabelText('Xem trước tiêu đề')).toHaveTextContent(/^\[HT-C\]-NVAN-<MST>-\d{8}$/);
    expect(screen.getByLabelText('Dòng 1 · Kênh tiếp nhận')).toHaveTextContent('Chat Nhận thông tin');
    for (const b of ['Lấy thông tin', 'Dùng mẫu log note chuẩn', 'Khôi phục giá trị tự điền', 'Hủy', 'Lưu template'])
      expect(screen.getByRole('button', { name: b })).toBeInTheDocument();
    expect(screen.getByText('Theo team của bạn')).toBeInTheDocument();
    expect(screen.getByText('Chữ đầu họ + đệm, tên viết đủ, bỏ dấu (Phạm Đình Trữ → PDTRU)')).toBeInTheDocument();
  });

  it('tab Email: không có Tiêu đề, Dòng nháp, Log note; Ticket Type tự điền', () => {
    const { container } = setup('email');
    expect(labelsOf(container).filter((l) => PICK_LABELS.includes(l))).toEqual(PICK_LABELS);
    expect(screen.queryByRole('heading', { name: 'Tiêu đề' })).toBeNull();
    expect(screen.queryByRole('heading', { name: /Dòng nháp/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Log note' })).toBeNull();
    expect(screen.getByText(/^Mỗi email tạo 1 ticket và thêm 1 dòng nháp/)).toBeInTheDocument();
    expect(screen.getByLabelText('Ticket Type')).toHaveTextContent('Email HT (1500)');
    expect(within(fieldOf('Ticket Type')).getByText('tự điền')).toBeInTheDocument();
  });

  it('Team Head, Assigned User chỉ hiển thị, không phải ô nhập', () => {
    setup();
    const head = screen.getByLabelText('Team Head');
    const user = screen.getByLabelText('Assigned User');
    expect(head.tagName).toBe('OUTPUT');
    expect(user.tagName).toBe('OUTPUT');
    expect(head).toHaveTextContent('Trần Thị B');
    expect(user).toHaveTextContent('Nguyễn Văn An');
    expect(screen.getByText('Luôn là Trưởng phòng')).toBeInTheDocument();
    expect(screen.getByText('Luôn là chính bạn')).toBeInTheDocument();
  });

  it('sửa Category: đã sửa tay · Khôi phục; bấm Khôi phục về tự điền', async () => {
    vi.spyOn(apiClient.ts24, 'options').mockResolvedValue({ items: [P(5, 'Hỗ trợ'), P(7, 'Khác')], truncated: false });
    setup();
    expect(within(fieldOf('Category')).getByText('tự điền')).toBeInTheDocument();
    await pick('Category', 'Khác');
    const f = fieldOf('Category');
    expect(f).toHaveTextContent('đã sửa tay · Khôi phục');
    expect(screen.getByLabelText('Category')).toHaveTextContent('Khác');
    fireEvent.click(within(f).getByRole('button', { name: 'Khôi phục Category' }));
    expect(within(fieldOf('Category')).getByText('tự điền')).toBeInTheDocument();
    expect(screen.getByLabelText('Category')).toHaveTextContent('Hỗ trợ');
  });

  it('mọi ô giữ lưới 20px 36px 18px; lỗi bắt buộc thay gợi ý ở tầng 3, không gọi onSave', () => {
    const { container, onSave } = setup();
    // Lưới 3 tầng chỉ khai ở CSS (jsdom không nạp CSS): kiểm luật CSS, và mọi ô dùng đúng class, không style inline.
    expect(readFileSync('src/app/ts24.css', 'utf8')).toMatch(/\.ts24-f \{[^}]*grid-template-rows: 20px 36px 18px;/);
    const shape = () => [...container.querySelectorAll<HTMLElement>('.ts24-f')].map((f) => `${f.className}|${f.getAttribute('style')}|${f.childElementCount}`);
    const before = shape();
    expect(before.length).toBeGreaterThan(10);
    expect(new Set(before)).toEqual(new Set(['ts24-f|null|3']));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu template' }));
    expect(shape()).toEqual(before);
    expect(within(fieldOf('Tags')).getByRole('alert')).toHaveTextContent('Vui lòng chọn Tags');
    expect(within(fieldOf('Ticket Type')).getByRole('alert')).toHaveTextContent('Vui lòng chọn Ticket Type');
    expect(within(fieldOf('Team')).queryByRole('alert')).toBeNull();
    expect(fieldOf('Tags').lastElementChild).toHaveAttribute('role', 'alert');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('Tên viết tắt sai (rỗng, có số) báo lỗi bản cũ ở tầng 3, không gọi onSave', () => {
    const { onSave } = setup();
    const f = fieldOf('Tên viết tắt');
    for (const v of ['', 'ab1']) {
      fireEvent.change(screen.getByLabelText('Tên viết tắt'), { target: { value: v } });
      fireEvent.click(screen.getByRole('button', { name: 'Lưu template' }));
      expect(within(f).getByRole('alert')).toHaveTextContent('Chỉ chữ cái A-Z không dấu, tối đa 20 chữ');
      expect(f.childElementCount).toBe(3);
    }
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Tên viết tắt'), { target: { value: 'pdtru' } });
    expect(within(f).queryByRole('alert')).toBeNull();
  });

  it('thiếu Team báo "Vui lòng chọn Team"; đủ thì Lưu gọi onSave với manual', async () => {
    vi.spyOn(apiClient.ts24, 'options').mockImplementation(async (f) => ({
      items: f === 'ticketType' ? [P(11, 'Chat HT (1700)')] : f === 'tag' ? [P(12, 'Hỗ trợ sử dụng')] : [P(7, 'Team Khác')],
      truncated: false,
    }));
    const { onSave } = setup('ticket', { ...SETTINGS, auto: { ...SETTINGS.auto, team: null } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu template' }));
    expect(within(fieldOf('Team')).getByRole('alert')).toHaveTextContent('Vui lòng chọn Team');
    await pick('Ticket Type', 'Chat HT (1700)');
    await pick('Team', 'Team Khác');
    await pick('Tags', 'Hỗ trợ sử dụng');
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu template' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    const body = onSave.mock.calls[0]![0] as Ts24TicketTemplate;
    expect(body.team).toEqual(P(7, 'Team Khác'));
    expect(body.manual).toEqual(expect.arrayContaining(['team', 'tag']));
    expect(body.manual).not.toContain('ticketType');
  });

  it('Lấy thông tin điền 6 ô, đánh dấu đã sửa tay, không đổi Team Head/Assigned User', async () => {
    const info = vi.spyOn(apiClient.ts24, 'info').mockResolvedValue({
      ticketType: P(11, 'Chat HT (1700)'),
      team: P(30, 'Team X'),
      subject: P(31, 'TaxOnline | Thuế điện tử'),
      category: P(32, 'Cat X'),
      subCategory: P(33, 'Sub X'),
      tag: P(34, 'Lỗi hệ thống'),
    });
    setup();
    fireEvent.change(screen.getByLabelText('Điền nhanh từ một ticket có sẵn:'), { target: { value: ' ticket/5 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lấy thông tin' }));
    await waitFor(() => expect(screen.getByLabelText('Category')).toHaveTextContent('Cat X'));
    expect(info).toHaveBeenCalledWith('TICKET/5');
    for (const l of ['Team', 'Ticket Subject Type', 'Category', 'Sub Category', 'Tags'])
      expect(fieldOf(l)).toHaveTextContent('đã sửa tay · Khôi phục');
    expect(screen.getByLabelText('Ticket Type')).toHaveTextContent('Chat HT (1700)');
    expect(screen.getByLabelText('Team Head')).toHaveTextContent('Trần Thị B');
    expect(screen.getByLabelText('Dòng 2 · Kênh hoàn thành')).toHaveTextContent('Chat Hoàn Thành');
  });

  it('Lấy thông tin: mã sai hoặc API lỗi hiện ở tầng 3 của ô mã', async () => {
    const info = vi.spyOn(apiClient.ts24, 'info').mockRejectedValue(new ApiError('NOT_FOUND', 404, 'Không tìm thấy ticket'));
    setup();
    const input = screen.getByLabelText('Điền nhanh từ một ticket có sẵn:');
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lấy thông tin' }));
    const f = input.closest('.ts24-f') as HTMLElement;
    expect(within(f).getByRole('alert')).toHaveTextContent('Mã ticket phải có dạng TICKET/123 hoặc số id');
    expect(info).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '9' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await within(f).findByText('Không tìm thấy ticket')).toHaveAttribute('role', 'alert');
    expect(f.childElementCount).toBe(3);
  });

  it('Khôi phục giá trị tự điền bỏ hết đã sửa tay; Hủy về giá trị đã lưu', async () => {
    vi.spyOn(apiClient.ts24, 'info').mockResolvedValue({ team: P(30, 'Team X'), category: P(32, 'Cat X') });
    setup();
    fireEvent.change(screen.getByLabelText('Tên viết tắt'), { target: { value: 'abc' } });
    expect(screen.getByLabelText('Tên viết tắt')).toHaveValue('ABC');
    fireEvent.change(screen.getByLabelText('Điền nhanh từ một ticket có sẵn:'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lấy thông tin' }));
    await waitFor(() => expect(screen.getByLabelText('Team')).toHaveTextContent('Team X'));
    fireEvent.click(screen.getByRole('button', { name: 'Khôi phục giá trị tự điền' }));
    expect(screen.queryByText(/đã sửa tay/)).toBeNull();
    expect(screen.getByLabelText('Team')).toHaveTextContent('Hỗ trợ kỹ thuật');
    expect(screen.getByLabelText('Tên viết tắt')).toHaveValue('NVAN');
    fireEvent.change(screen.getByLabelText('Nhóm'), { target: { value: 'iBH' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.getByLabelText('Nhóm')).toHaveValue('');
  });

  it('Dùng mẫu log note chuẩn điền đúng hằng số, không lưu', () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByLabelText(/^Mẫu log note/), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Dùng mẫu log note chuẩn' }));
    expect(screen.getByLabelText(/^Mẫu log note/)).toHaveValue(TS24_LOG_NOTE_DEFAULT);
    expect(onSave).not.toHaveBeenCalled();
  });
});
