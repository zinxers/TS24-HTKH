import type { CurrentUser, Ts24Settings, Ts24TicketTemplate } from '@ts24-htkh/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../../lib/api-client';
import { renderWithUser } from '../../../test/render-with-user';
import { installFakeLocks } from '../../../test/fake-locks';
import { batchRunning } from '../batch-lock';
import { clearOdooOptions } from '../useOdooOptions';
import { Ts24ImagesScreen } from './Ts24ImagesScreen';
import { LOAD_FAIL, expectRetry } from '../../../test/retry';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('./prepare-image', () => ({
  prepareImage: vi.fn(async (f: File) => ({ name: f.name, mimeType: 'image/jpeg', base64: 'AAAA' })),
}));

const ME: CurrentUser = { id: 'u1', email: 'minh@ts24.vn', fullName: 'Nguyễn Minh', role: 'staff', teamId: null, avatarKey: null };
const P = (id: number, name: string) => ({ id, name });
const TICKET: Ts24TicketTemplate = {
  ticketType: P(1, 'Điện thoại HT (1000)'), tag: P(2, 'Hỗ trợ sử dụng'), team: P(3, 'Hỗ trợ kỹ thuật'),
  teamHead: null, user: null, subject: null, category: null, subCategory: null,
  manual: [], kenhCode: 'C', abbrev: 'NM', nhom: 'HT1', logNote: '{hoTen} {noiDung}',
};
const settings = (ticket: Ts24TicketTemplate | null): Ts24Settings => ({
  auto: { abbrev: 'NM', emailTicketType: null, tag: TICKET.tag, team: TICKET.team },
  templates: { ticket, email: null },
});
const DRAFT_KEY = 'ts24-htkh:kpi-draft:u1';
const img = (name: string, size?: number) => {
  const f = new File(['x'], name, { type: 'image/jpeg', lastModified: Date.UTC(2026, 11, 8, 2, 0) });
  if (size) Object.defineProperty(f, 'size', { value: size });
  return f;
};
const mstOf = (i: number) => String(100000000 + i).padStart(10, '0');
const dialog = () => screen.getAllByRole('dialog', { hidden: true }).at(-1)!;

function setup(ticket: Ts24TicketTemplate | null = TICKET, extra?: React.ReactNode) {
  vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(settings(ticket));
  const lookup = vi.spyOn(apiClient.ts24, 'lookup').mockImplementation(async (msts) =>
    msts.map((mst) => ({ mst, partner: { id: Number(mst), name: `Cty ${mst}`, vat: mst, email: '' }, candidates: [], error: '' })),
  );
  renderWithUser(
    <>
      {extra}
      <Ts24ImagesScreen />
    </>,
    ME,
  );
  return { lookup };
}
async function drop(files: File[]) {
  const input = await screen.findByLabelText('Chọn ảnh');
  await waitFor(() => expect(input).toBeEnabled());
  fireEvent.change(input, { target: { files } });
}
async function create(n: number) {
  const btn = await screen.findByRole('button', { name: `Tạo ${n} ticket` });
  await waitFor(() => expect(btn).toBeEnabled());
  fireEvent.click(btn);
  fireEvent.click(within(dialog()).getByRole('button', { name: 'Tạo ticket' }));
}

describe('Ts24ImagesScreen', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    push.mockReset();
    localStorage.clear();
    clearOdooOptions();
  });

  it('preview marks bad names and >5 MB files ✗ and counts valid', async () => {
    setup();
    await drop([img('0101234567-C-In HĐ.jpg'), img('anh-sai.jpg'), img('0309876543-PI-Lỗi.png', 6 * 1024 * 1024)]);
    expect(await screen.findByText('3 ảnh · 1 hợp lệ · 2 lỗi')).toBeInTheDocument();
    expect(screen.getByText(/^✗ Tên ảnh phải có dạng/)).toBeInTheDocument();
    expect(screen.getByText('✗ Ảnh lớn hơn 5 MB')).toBeInTheDocument();
    expect(screen.getByText('Cty 0101234567')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo 1 ticket' })).toBeEnabled();
  });

  it('one lookup call for the batch', async () => {
    const { lookup } = setup();
    await drop([img('0101234567-C-A.jpg'), img('0101234567-PI-B.jpg'), img('0309876543-C-C.jpg')]);
    await screen.findByText('3 ảnh · 3 hợp lệ · 0 lỗi');
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith(['0101234567', '0309876543']);
  });

  it('khách không tìm thấy thì ✗ theo lỗi từ server', async () => {
    setup();
    vi.mocked(apiClient.ts24.lookup).mockResolvedValue([
      { mst: '0101234567', partner: null, candidates: [], error: 'Không tìm thấy khách hàng có MST 0101234567' },
    ]);
    await drop([img('0101234567-C-A.jpg')]);
    expect(await screen.findByText('✗ Không tìm thấy khách hàng có MST 0101234567')).toBeInTheDocument();
  });

  it('create asks ConfirmDialog with the exact text', async () => {
    setup();
    const createTicket = vi.spyOn(apiClient.ts24, 'createTicket');
    await drop([img('0101234567-C-A.jpg'), img('0309876543-C-B.jpg')]);
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo 2 ticket' }));
    expect(within(dialog()).getByText('Tạo 2 ticket, Odoo gửi email cho khách, không thu hồi được.')).toBeInTheDocument();
    expect(createTicket).not.toHaveBeenCalled();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Hủy' }));
    expect(createTicket).not.toHaveBeenCalled();
  });

  it('gửi đúng dữ liệu theo Template và ảnh đã thu nhỏ', async () => {
    setup();
    const createTicket = vi.spyOn(apiClient.ts24, 'createTicket').mockResolvedValue({ odooId: 7, name: 'HT/7', warning: '', closed: false });
    vi.spyOn(apiClient.ts24, 'closeTickets').mockResolvedValue({ closed: [7], names: {} });
    fireEvent.change(await screen.findByLabelText('Ngày'), { target: { value: '2026-12-05' } });
    await drop([img('0101234567-C-In HĐ.jpg')]);
    await create(1);
    await screen.findByText('✓ HT/7 · đã đóng');
    expect(createTicket).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        kind: 'image',
        autoClose: false,
        partnerId: 101234567,
        mst: '0101234567',
        kenhCode: 'C',
        title: '[HT-C]-NM-0101234567-20261205',
        noiDung: 'In HĐ',
        logNote: 'Nguyễn Minh In HĐ',
        ticketType: TICKET.ticketType,
        tag: TICKET.tag,
        team: TICKET.team,
        image: { name: '0101234567-C-In HĐ.jpg', mimeType: 'image/jpeg', base64: 'AAAA' },
      }),
    );
  });

  it('giữ khóa lô tới khi đóng xong ticket cuối lô', async () => {
    const uninstall = installFakeLocks();
    setup();
    vi.spyOn(apiClient.ts24, 'createTicket').mockResolvedValue({ odooId: 7, name: 'HT/7', warning: '', closed: false });
    let closed!: () => void;
    const close = vi
      .spyOn(apiClient.ts24, 'closeTickets')
      .mockImplementation(() => new Promise((r) => (closed = () => r({ closed: [7], names: {} }))));
    await drop([img('0101234567-C-A.jpg')]);
    await create(1);
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(await batchRunning('u1')).toBe(true);
    closed();
    await screen.findByText('✓ HT/7 · đã đóng');
    await waitFor(async () => expect(await batchRunning('u1')).toBe(false));
    uninstall();
  });

  const many = (mst: string) => [1, 2, 3].map((n) => ({ id: Number(mst) * 10 + n, name: `Cty ${mst}`, vat: mst, email: `kh${n}@x.vn` }));
  const lookupMany = () =>
    vi.mocked(apiClient.ts24.lookup).mockImplementation(async (msts) =>
      msts.map((mst) => (mst === '3' ? { mst, partner: { id: 3, name: 'Cty 3', vat: '3', email: '' }, candidates: [], error: '' } : { mst, partner: many(mst)[1]!, candidates: many(mst), error: '' })),
    );

  it('nhiều khách trùng MST: mặc định khách thứ hai, đổi khách chỉ đổi dòng đó; hộp xác nhận nhắc kiểm tra', async () => {
    setup();
    lookupMany();
    const createTicket = vi.spyOn(apiClient.ts24, 'createTicket').mockResolvedValue({ odooId: 7, name: 'HT/7', warning: '', closed: false });
    vi.spyOn(apiClient.ts24, 'closeTickets').mockResolvedValue({ closed: [7], names: {} });
    await drop([img('1-C-A.jpg'), img('2-C-B.jpg'), img('3-C-C.jpg')]);
    fireEvent.change(await screen.findByRole('combobox', { name: 'Khách của 1-C-A.jpg' }), { target: { value: '13' } });
    expect(screen.getByRole('combobox', { name: 'Khách của 2-C-B.jpg' })).toHaveValue('22');
    expect(screen.queryByRole('combobox', { name: 'Khách của 3-C-C.jpg' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo 3 ticket' }));
    expect(dialog()).toHaveTextContent('Dòng 1, 2 có nhiều khách trùng MST. Kiểm tra cột Khách trước khi tạo.');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Tạo ticket' }));
    await waitFor(() => expect(createTicket).toHaveBeenCalledTimes(3));
    expect(createTicket.mock.calls.map(([i]) => [i.mst, i.partnerId])).toEqual([['1', 13], ['2', 22], ['3', 3]]);
    await screen.findByText(/^Đã tạo 3/);
    expect(screen.getByRole('combobox', { name: 'Khách của 1-C-A.jpg' })).toBeDisabled(); // đã gửi: không đổi nữa
    expect(screen.getByRole('combobox', { name: 'Khách của 1-C-A.jpg' })).toHaveValue('13');
  });

  it('khách chỉ khớp tên: dòng và hộp xác nhận đều nhắc kiểm tra', async () => {
    setup();
    const only = { id: 9, name: 'Chi nhánh 1', vat: '0999', email: '' };
    vi.mocked(apiClient.ts24.lookup).mockResolvedValue([{ mst: '1', partner: only, candidates: [only], error: '' }]);
    await drop([img('1-C-A.jpg')]);
    expect(await screen.findByText('Chờ, kiểm tra khách')).toHaveClass('tone-warn');
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo 1 ticket' }));
    expect(dialog()).toHaveTextContent('Dòng 1 chỉ khớp theo tên, không đúng MST.');
  });

  it('lô đang chạy: khóa ô chọn khách kể cả dòng còn chờ', async () => {
    setup();
    lookupMany();
    vi.spyOn(apiClient.ts24, 'createTicket').mockReturnValue(new Promise(() => {}));
    await drop(['1', '2', '4', '5', '6'].map((m) => img(`${m}-C-A.jpg`))); // 4 dòng gửi cùng lúc, dòng thứ 5 còn chờ
    await create(5);
    await screen.findByText(/Đang tạo ticket/);
    expect(screen.getByText('Chờ')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Khách của 6-C-A.jpg' })).toBeDisabled();
  });

  it('locked while running', async () => {
    setup();
    vi.spyOn(apiClient.ts24, 'createTicket').mockReturnValue(new Promise(() => {}));
    await drop([img('0101234567-C-A.jpg')]);
    await create(1);
    expect(await screen.findByText(/Đang tạo ticket, giữ tab này mở/)).toBeInTheDocument();
    expect(screen.getByText(/0\/1/)).toBeInTheDocument();
    expect(await screen.findByText(/1 đang gửi cùng lúc/)).toBeInTheDocument();
    expect(screen.getByLabelText('Chọn ảnh')).toBeDisabled();
    expect(screen.getByLabelText('Ngày')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tạo ticket' })).toBeDisabled();
    expect(await screen.findByText('⟳ đang gửi')).toBeInTheDocument();
  });

  it('khung lô đứng ngay trước bảng; hộp Dừng có nút Chạy tiếp', async () => {
    setup();
    vi.spyOn(apiClient.ts24, 'createTicket').mockReturnValue(new Promise(() => {}));
    expect(await screen.findByRole('button', { name: 'Tạo ticket' })).toHaveAccessibleDescription('Thả ảnh vào trước');
    await drop([img('0101234567-C-A.jpg')]);
    await create(1);
    await waitFor(() => expect(document.querySelector('.ts24-running')).not.toBeNull());
    expect(document.querySelector('.ts24-running')!.nextElementSibling).toContainElement(screen.getByRole('table'));
    fireEvent.click(screen.getByRole('button', { name: 'Dừng' }));
    expect(within(dialog()).getByRole('button', { name: 'Chạy tiếp' })).toBeInTheDocument();
  });

  it('Xóa danh sách hỏi ConfirmDialog rồi mới xóa', async () => {
    setup();
    await drop([img('0101234567-C-A.jpg'), img('anh-sai.jpg')]);
    await screen.findByText('2 ảnh · 1 hợp lệ · 1 lỗi');
    fireEvent.click(screen.getByRole('button', { name: 'Xóa danh sách' }));
    expect(within(dialog()).getByText('Xóa 2 ảnh khỏi danh sách? Ticket đã tạo không bị ảnh hưởng.')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Hủy' }));
    expect(screen.getByText('2 ảnh · 1 hợp lệ · 1 lỗi')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa danh sách' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Xóa' }));
    await waitFor(() => expect(screen.queryByText(/2 ảnh/)).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Xóa danh sách' })).not.toBeInTheDocument();
  });

  it('Xóa danh sách bị khóa khi lô đang chạy', async () => {
    setup();
    vi.spyOn(apiClient.ts24, 'createTicket').mockReturnValue(new Promise(() => {}));
    await drop([img('0101234567-C-A.jpg')]);
    await create(1);
    await screen.findByText(/Đang tạo ticket/);
    expect(screen.getByRole('button', { name: 'Xóa danh sách' })).toBeDisabled();
  });

  it('dải nhắc hiện số ảnh đang gửi thật, giảm khi lô hạ tải', async () => {
    setup();
    const { ApiError } = await import('../../../lib/api-client');
    let n = 0;
    vi.spyOn(apiClient.ts24, 'createTicket').mockImplementation(() => {
      n += 1;
      return n === 1 ? Promise.reject(new ApiError('TS24', 502, 'Odoo bận')) : new Promise(() => {});
    });
    await drop(Array.from({ length: 6 }, (_, i) => img(`${mstOf(i)}-C-Việc ${i}.jpg`)));
    await create(6);
    expect(await screen.findByText(/3 đang gửi cùng lúc/)).toBeInTheDocument();
  });

  it('end of batch closes ok rows in groups of 50, adds 2 draft rows per ticket and shows the summary', async () => {
    setup();
    let id = 0;
    vi.spyOn(apiClient.ts24, 'createTicket').mockImplementation(async () => {
      id += 1;
      return { odooId: id, name: id === 1 ? '' : `HT/${id}`, warning: '', closed: false };
    });
    const close = vi
      .spyOn(apiClient.ts24, 'closeTickets')
      .mockImplementation(async (ids) => ({ closed: ids, names: (ids.includes(1) ? { 1: 'HT/1' } : {}) as Record<number, string> }));
    await drop(Array.from({ length: 51 }, (_, i) => img(`${mstOf(i)}-C-Việc ${i}.jpg`)));
    await create(51);
    expect(
      await screen.findByText('Đã tạo 51 (đã đóng 51), thêm 102 dòng nháp vào Báo cáo; lỗi 0', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(close).toHaveBeenCalledTimes(2);
    expect(close.mock.calls.map((c) => c[0].length)).toEqual([50, 1]);
    expect(screen.getByText('✓ HT/1 · đã đóng')).toBeInTheDocument();
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY)!) as { ticket: string; kenh: string }[];
    expect(draft).toHaveLength(102);
    expect(draft.filter((r) => r.ticket === 'HT/1')).toMatchObject([
      { ticket: 'HT/1', kenh: 'Chat Nhận thông tin' },
      { ticket: 'HT/1', kenh: 'Chat Hoàn Thành' },
    ]);
    expect(screen.queryByText(/Đang tạo ticket, giữ tab này mở/)).toBeNull();
  });

  it('lưu dòng nháp ngay khi từng ticket tạo xong, không chờ hết lô', async () => {
    setup();
    vi.spyOn(apiClient.ts24, 'createTicket')
      .mockResolvedValueOnce({ odooId: 1, name: 'HT/1', warning: '', closed: false })
      .mockReturnValue(new Promise(() => {}));
    await drop([img('0101234567-C-A.jpg'), img('0309876543-C-B.jpg')]);
    await create(2);
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '[]')).toMatchObject([
        { ticket: 'HT/1', kenh: 'Chat Nhận thông tin' },
        { ticket: 'HT/1', kenh: 'Chat Hoàn Thành' },
      ]),
    );
  });

  it('close failure keeps ✓ without đã đóng', async () => {
    setup();
    vi.spyOn(apiClient.ts24, 'createTicket').mockResolvedValue({ odooId: 9, name: 'HT/9', warning: '', closed: false });
    vi.spyOn(apiClient.ts24, 'closeTickets').mockRejectedValue(new TypeError('fetch failed'));
    await drop([img('0101234567-C-A.jpg')]);
    await create(1);
    expect(await screen.findByText('Đã tạo 1 (đã đóng 0), thêm 2 dòng nháp vào Báo cáo; lỗi 0')).toBeInTheDocument();
    expect(screen.getByText('✓ HT/9')).toBeInTheDocument();
    expect(screen.queryByText(/đã đóng$/)).toBeNull();
    expect(JSON.parse(localStorage.getItem(DRAFT_KEY)!)).toHaveLength(2);
    // Xong lô màn hình cuộn tới khung kết quả: lý do phải nằm trong khung, không ở trên form.
    expect(document.querySelector('.ts24-result')).toContainElement(screen.getByText(/^Chưa đóng được ticket: /));
  });

  it('ảnh lỗi và không rõ đếm vào lỗi Y, không bao giờ gửi lại', async () => {
    setup();
    const createTicket = vi
      .spyOn(apiClient.ts24, 'createTicket')
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValue({ odooId: 2, name: 'HT/2', warning: '', closed: false });
    vi.spyOn(apiClient.ts24, 'closeTickets').mockResolvedValue({ closed: [2], names: {} });
    await drop([img('0101234567-C-A.jpg'), img('0309876543-C-B.jpg'), img('sai.jpg')]);
    await create(2);
    expect(await screen.findByText('Đã tạo 1 (đã đóng 1), thêm 2 dòng nháp vào Báo cáo; lỗi 2')).toBeInTheDocument();
    expect(screen.getByText('? Không rõ đã tạo chưa – kiểm tra trên TS24')).toBeInTheDocument();
    expect(createTicket).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Tạo ticket' })).toBeDisabled();
  });

  it('missing Ticket Type blocks create with a required error', async () => {
    setup(null);
    await drop([img('0101234567-C-A.jpg')]);
    expect(await screen.findByText('Vui lòng chọn Ticket Type')).toBeInTheDocument();
    expect(screen.queryByText('Vui lòng chọn Tags')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Tạo 1 ticket' })).toBeDisabled();
  });

  it('summary strip shows Template names and links to the ticket tab', async () => {
    setup({ ...TICKET, teamHead: P(4, 'Lê Trưởng'), user: P(5, 'Nguyễn Minh'), subject: P(6, 'Hỗ trợ'), category: P(7, 'Kế toán'), subCategory: P(8, 'Hóa đơn'), manual: ['teamHead', 'user', 'subject', 'category', 'subCategory'] });
    const strip = await screen.findByText(/Template Ticket:/);
    expect(strip).toHaveTextContent('Team Hỗ trợ kỹ thuật · Team Head Lê Trưởng · Assigned User Nguyễn Minh · Hỗ trợ · Kế toán / Hóa đơn');
    expect(screen.getByRole('link', { name: 'Sửa template' })).toHaveAttribute('href', '/ts24/settings?tab=ticket');
  });

  it('đổi Tags chỉ áp dụng cho đợt: create nhận tag mới, draft count 2, không lưu Template, phát ts24:tickets-changed', async () => {
    setup();
    vi.spyOn(apiClient.ts24, 'options').mockResolvedValue({ items: [P(9, 'Lỗi phần mềm')], truncated: false });
    const save = vi.spyOn(apiClient.ts24, 'saveTemplate');
    const createTicket = vi.spyOn(apiClient.ts24, 'createTicket').mockResolvedValue({ odooId: 7, name: 'HT/7', warning: '', closed: false });
    vi.spyOn(apiClient.ts24, 'closeTickets').mockResolvedValue({ closed: [7], names: {} });
    const changed = vi.fn();
    window.addEventListener('ts24:tickets-changed', changed);
    fireEvent.click(await screen.findByRole('combobox', { name: /Tags/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Lỗi phần mềm' }));
    await drop([img('0101234567-C-In HĐ.jpg')]);
    await create(1);
    await screen.findByText('✓ HT/7 · đã đóng');
    expect(createTicket).toHaveBeenCalledWith(
      expect.objectContaining({
        tag: P(9, 'Lỗi phần mềm'),
        ticketType: TICKET.ticketType,
        noiDung: 'In HĐ',
        draft: expect.objectContaining({ count: 2 }),
      }),
    );
    expect(save).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalled();
    window.removeEventListener('ts24:tickets-changed', changed);
  });

  it('khóa Ticket Type, Tags khi lô đang chạy', async () => {
    setup();
    vi.spyOn(apiClient.ts24, 'createTicket').mockReturnValue(new Promise(() => {}));
    await drop([img('0101234567-C-A.jpg')]);
    await create(1);
    await screen.findByText('⟳ đang gửi');
    expect(screen.getByRole('combobox', { name: /Ticket Type/ })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /Tags/ })).toBeDisabled();
  });

  it('leave guard asks before in-app navigation while running', async () => {
    setup(TICKET, <a href="/kpi">Báo cáo KPI</a>);
    vi.spyOn(apiClient.ts24, 'createTicket').mockReturnValue(new Promise(() => {}));
    await drop([img('0101234567-C-A.jpg')]);
    await create(1);
    await screen.findByText('⟳ đang gửi');
    act(() => {
      fireEvent.click(screen.getByRole('link', { name: 'Báo cáo KPI' }));
    });
    expect(
      within(dialog()).getByText(
        'Đang tạo 0/1 ticket. Rời trang sẽ dừng các ảnh chưa gửi; ticket đang gửi dở có thể đã được tạo.',
      ),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(within(dialog()).getByRole('button', { name: 'Ở lại' })).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Rời trang' }));
    expect(push).toHaveBeenCalledWith('/kpi');
  });

  it('phiên TS24 hết hạn giữa lô mở hộp đăng nhập, đăng nhập xong chạy tiếp', async () => {
    setup();
    const { ApiError } = await import('../../../lib/api-client');
    const createTicket = vi
      .spyOn(apiClient.ts24, 'createTicket')
      .mockRejectedValueOnce(new ApiError('TS24_AUTH', 401, 'Phiên TS24 đã hết hạn'))
      .mockResolvedValue({ odooId: 3, name: 'HT/3', warning: '', closed: false });
    vi.spyOn(apiClient.ts24, 'closeTickets').mockResolvedValue({ closed: [3], names: {} });
    const login = vi.spyOn(apiClient.ts24, 'login').mockResolvedValue({
      reachable: true, latencyMs: 1, loggedIn: true, odooLogin: 'minh@ts24.vn', odooName: 'Minh', checkedAt: null,
    });
    await drop([img('0101234567-C-A.jpg')]);
    await create(1);
    fireEvent.change(await screen.findByLabelText('Mật khẩu TS24'), { target: { value: 'pw' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Đã tạo 1 (đã đóng 1), thêm 2 dòng nháp vào Báo cáo; lỗi 0')).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith('pw');
    expect(createTicket).toHaveBeenCalledTimes(2);
  });

  it('rời trang khi hộp đăng nhập đang mở: lô kết thúc, vẫn đóng ticket và lưu dòng nháp', async () => {
    const { ApiError } = await import('../../../lib/api-client');
    vi.spyOn(apiClient.ts24, 'settings').mockResolvedValue(settings(TICKET));
    vi.spyOn(apiClient.ts24, 'lookup').mockImplementation(async (msts) =>
      msts.map((mst) => ({ mst, partner: { id: Number(mst), name: `Cty ${mst}`, vat: mst, email: '' }, candidates: [], error: '' })),
    );
    vi.spyOn(apiClient.ts24, 'createTicket')
      .mockResolvedValueOnce({ odooId: 11, name: 'HT/11', warning: '', closed: false })
      .mockRejectedValue(new ApiError('TS24_AUTH', 401, 'Phiên TS24 đã hết hạn'));
    const close = vi.spyOn(apiClient.ts24, 'closeTickets').mockResolvedValue({ closed: [11], names: {} });
    const view = renderWithUser(<Ts24ImagesScreen />, ME);
    await drop([img('0101234567-C-A.jpg'), img('0309876543-C-B.jpg')]);
    await create(2);
    await screen.findByLabelText('Mật khẩu TS24');
    view.unmount();
    await waitFor(() => expect(close).toHaveBeenCalledWith([11]));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '[]')).toHaveLength(2));
  });
});

it('tải lỗi: Thử lại tải lại Template', async () => {
  vi.restoreAllMocks();
  vi.spyOn(apiClient.ts24, 'settings').mockRejectedValueOnce(LOAD_FAIL).mockResolvedValue(settings(TICKET));
  renderWithUser(<Ts24ImagesScreen />, ME);
  await expectRetry(() => screen.findByLabelText('Ticket Type'));
});
