import { KENH, type CurrentUser, type KpiRowResult } from '@ts24-htkh/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { KpiEntryScreen } from './KpiEntryScreen';

const USER: CurrentUser = { id: 'u1', email: 'a@example.com', fullName: 'Nhân Viên A', role: 'staff', teamId: 't1', avatarKey: null };

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

async function openWithRow() {
  renderWithUser(<KpiEntryScreen />, USER);
  fireEvent.click(await screen.findByRole('button', { name: '+ Thêm dòng' }));
}

function fillRow(n: number, ticket: string) {
  fireEvent.change(screen.getByLabelText(`Ticket dòng ${n}`), { target: { value: ticket } });
  fireEvent.change(screen.getByLabelText(`Kênh - Tình trạng dòng ${n}`), { target: { value: 'Email Hoàn Thành' } });
  fireEvent.change(screen.getByLabelText(`Phân loại dòng ${n}`), { target: { value: 'Hỗ trợ sử dụng' } });
  fireEvent.change(screen.getByLabelText(`Nội dung dòng ${n}`), { target: { value: 'Hướng dẫn khách' } });
}

describe('KpiEntryScreen', () => {
  it('chưa có dòng thì không có nút Gửi; Thêm dòng không hỏi xác nhận', async () => {
    renderWithUser(<KpiEntryScreen />, USER);
    await screen.findByRole('button', { name: '+ Thêm dòng' });
    expect(screen.queryByRole('button', { name: /^Gửi/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '+ Thêm dòng' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Ticket dòng 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gửi 1 dòng' })).toBeEnabled();
  });

  it.each([
    [1000, false],
    [999, true],
  ])('%i dòng: Thêm dòng bật=%s', async (n, enabled) => {
    const rows = Array.from({ length: n }, (_, i) => ({ rowId: `row-${String(i).padStart(8, '0')}`, ticket: '', kenh: '', phanLoai: '', noiDung: '' }));
    localStorage.setItem('ts24-htkh:kpi-draft:u1', JSON.stringify(rows));
    renderWithUser(<KpiEntryScreen />, USER);
    const btn = await screen.findByRole('button', { name: '+ Thêm dòng' });
    if (enabled) expect(btn).toBeEnabled();
    else expect(btn).toBeDisabled();
  }, 15_000); // findByRole quét 1000 dòng trong jsdom: máy CI từng quá 5 giây

  it('bấm Gửi mở ConfirmDialog "Gửi N dòng?"; Hủy không gọi API', async () => {
    const submit = vi.spyOn(apiClient.kpi, 'submit');
    await openWithRow();
    fillRow(1, 'TICKET/1');
    fireEvent.click(screen.getByRole('button', { name: 'Gửi 1 dòng' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Gửi 1 dòng?' })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(submit).not.toHaveBeenCalled();
  });

  it('xác nhận gửi đúng các dòng; dòng ok biến mất, dòng lỗi hiện thông báo cạnh ô', async () => {
    await openWithRow();
    fireEvent.click(screen.getByRole('button', { name: '+ Thêm dòng' }));
    fillRow(1, 'TICKET/1');
    fillRow(2, 'TICKET/2');
    const sent = vi.fn(async (rows: unknown[]) => {
      const [a, b] = rows as { rowId: string }[];
      return {
        createdAt: '2026-11-19T02:42:00.000Z',
        results: [
          { rowId: a!.rowId, status: 'ok' as const },
          { rowId: b!.rowId, status: 'error' as const, errors: [{ field: 'ticket', message: 'Ticket phải có dạng TICKET/số' }] },
        ],
      };
    });
    vi.spyOn(apiClient.kpi, 'submit').mockImplementation(sent);
    fireEvent.click(screen.getByRole('button', { name: 'Gửi 2 dòng' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Gửi \d+ dòng$/ }));
    expect(await screen.findByText('Ticket phải có dạng TICKET/số')).toBeInTheDocument();
    expect(sent.mock.calls[0]![0]).toEqual([
      expect.objectContaining({ ticket: 'TICKET/1', kenh: 'Email Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'Hướng dẫn khách' }),
      expect.objectContaining({ ticket: 'TICKET/2' }),
    ]);
    expect((sent.mock.calls[0]![0] as object[])[0]).not.toHaveProperty('errors');
    expect(screen.getByLabelText('Ticket dòng 1')).toHaveValue('TICKET/2');
    expect(screen.getByText(/1 dòng cần sửa/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Vừa gửi' })).toBeInTheDocument();
    expect(screen.getByText('TICKET/1')).toBeInTheDocument();
  });

  it('API lỗi 400 hiện thông báo từ server, giữ nháp', async () => {
    await openWithRow();
    fillRow(1, 'TICKET/1');
    vi.spyOn(apiClient.kpi, 'submit').mockRejectedValue(new ApiError('VALIDATION', 400, 'Mỗi lần gửi tối đa 300 dòng'));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi 1 dòng' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Gửi \d+ dòng$/ }));
    expect(await screen.findByText('Gửi chưa xong 1 dòng, nháp vẫn còn trên máy này. Mỗi lần gửi tối đa 300 dòng.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Ticket dòng 1')).toHaveValue('TICKET/1'));
  });

  describe('gửi theo lượt', () => {
    type Row = { rowId: string };
    const okAll = (rows: unknown[]) => ({
      createdAt: '2026-11-19T02:42:00.000Z',
      results: (rows as Row[]).map((r) => ({ rowId: r.rowId, status: 'ok' as const }) as KpiRowResult),
    });
    // Lượt có 1 dòng lỗi nghiệp vụ (dòng đầu), còn lại ok.
    const oneError = (rows: unknown[]) => {
      const res = okAll(rows);
      res.results[0] = { rowId: res.results[0]!.rowId, status: 'error', errors: [{ field: 'ticket', message: 'Ticket trùng' }] };
      return res;
    };

    function seed(n: number) {
      const rows = Array.from({ length: n }, (_, i) => ({
        rowId: `row-${String(i).padStart(8, '0')}`,
        ticket: `TICKET/${i + 1}`,
        kenh: 'Email Hoàn Thành',
        phanLoai: 'Hỗ trợ sử dụng',
        noiDung: 'Hướng dẫn khách',
      }));
      localStorage.setItem('ts24-htkh:kpi-draft:u1', JSON.stringify(rows));
    }

    // Tìm nút trong chân bảng: getByRole quét cả 650 dòng nháp thì mất vài giây.
    const foot = () => within(document.querySelector<HTMLElement>('.entry-foot')!);

    async function sendAll(n: number) {
      const view = renderWithUser(<KpiEntryScreen />, USER);
      fireEvent.click(await foot().findByRole('button', { name: `Gửi ${n} dòng` }));
      const dialog = document.querySelector('dialog')!;
      const msg = dialog.textContent ?? '';
      fireEvent.click(within(dialog).getByRole('button', { name: /^Gửi \d+ dòng$/ }));
      return { view, msg };
    }

    const sizes = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((c) => (c[0] as unknown[]).length);

    it('650 dòng: hỏi một lần, gửi 3 lượt 300/300/50, nháp trống', async () => {
      seed(650);
      const submit = vi.spyOn(apiClient.kpi, 'submit').mockImplementation(async (rows) => okAll(rows));
      const { msg } = await sendAll(650);
      expect(msg).toContain('Gửi thành 3 lượt, mỗi lượt tối đa 300 dòng.');
      await waitFor(() => expect(foot().queryByRole('button', { name: /^Gửi/ })).toBeNull());
      expect(sizes(submit)).toEqual([300, 300, 50]);
      // Gửi kèm id chủ nháp ở mọi lượt.
      expect(submit.mock.calls.map((c) => c[1])).toEqual(['u1', 'u1', 'u1']);
    });

    const OTHER = 'Trình duyệt đã đăng nhập tài khoản khác. Tải lại trang rồi gửi lại.';

    it('409 tài khoản khác: hiện câu lỗi, nháp còn nguyên, không mời bấm Gửi lại', async () => {
      seed(2);
      vi.spyOn(apiClient.kpi, 'submit').mockRejectedValue(new ApiError('CONFLICT', 409, OTHER));
      await sendAll(2);
      const text = `Gửi chưa xong 2 dòng, nháp vẫn còn trên máy này. ${OTHER}`;
      expect(await screen.findByText(text)).toBeInTheDocument();
      expect(JSON.parse(localStorage.getItem('ts24-htkh:kpi-draft:u1')!)).toHaveLength(2);
    });

    it('409 ở lượt 2: báo số đã gửi, không mời bấm Gửi tiếp', async () => {
      seed(301);
      vi.spyOn(apiClient.kpi, 'submit')
        .mockImplementationOnce(async (rows) => okAll(rows))
        .mockRejectedValueOnce(new ApiError('CONFLICT', 409, OTHER));
      await sendAll(301);
      expect(await screen.findByText(`Đã gửi 300/301 dòng. ${OTHER}`)).toBeInTheDocument();
    });

    it('300 dòng: một lượt, không có câu chia lượt', async () => {
      seed(300);
      const submit = vi.spyOn(apiClient.kpi, 'submit').mockImplementation(async (rows) => okAll(rows));
      const { msg } = await sendAll(300);
      expect(msg).not.toContain('lượt');
      await waitFor(() => expect(foot().queryByRole('button', { name: /^Gửi/ })).toBeNull());
      expect(sizes(submit)).toEqual([300]);
    });

    it('301 dòng: 2 lượt', async () => {
      seed(301);
      const submit = vi.spyOn(apiClient.kpi, 'submit').mockImplementation(async (rows) => okAll(rows));
      const { msg } = await sendAll(301);
      expect(msg).toContain('Gửi thành 2 lượt, mỗi lượt tối đa 300 dòng.');
      await waitFor(() => expect(foot().queryByRole('button', { name: /^Gửi/ })).toBeNull());
      expect(sizes(submit)).toEqual([300, 1]);
    });

    it('lượt 2 lỗi mạng: dừng, lượt 1 rời nháp, báo Đã gửi 300/650', async () => {
      seed(650);
      const submit = vi
        .spyOn(apiClient.kpi, 'submit')
        .mockImplementationOnce(async (rows) => okAll(rows))
        .mockRejectedValueOnce(new ApiError('NETWORK', 0, 'Mất kết nối'));
      await sendAll(650);
      expect(await screen.findByText('Đã gửi 300/650 dòng. Mất kết nối. Bấm Gửi để gửi tiếp.')).toBeInTheDocument();
      expect(submit).toHaveBeenCalledTimes(2);
      expect(foot().getByRole('button', { name: 'Gửi 350 dòng' })).toBeInTheDocument();
    });

    it('lượt 1 có dòng lỗi nghiệp vụ rồi lượt 2 lỗi mạng: chỉ đếm dòng đã ghi', async () => {
      seed(650);
      vi.spyOn(apiClient.kpi, 'submit')
        .mockImplementationOnce(async (rows) => oneError(rows))
        .mockRejectedValueOnce(new ApiError('NETWORK', 0, 'Mất kết nối'));
      await sendAll(650);
      expect(await screen.findByText('Đã gửi 299/650 dòng. Mất kết nối. Bấm Gửi để gửi tiếp.')).toBeInTheDocument();
      expect(foot().getByRole('button', { name: 'Gửi 351 dòng' })).toBeInTheDocument();
    });

    it('lượt 1 có dòng lỗi nghiệp vụ: vẫn gửi lượt 2, đếm cộng dồn', async () => {
      seed(650);
      const submit = vi
        .spyOn(apiClient.kpi, 'submit')
        .mockImplementationOnce(async (rows) => oneError(rows))
        .mockImplementationOnce(async (rows) => oneError(rows))
        .mockImplementationOnce(async (rows) => okAll(rows));
      await sendAll(650);
      expect(await screen.findByText(/2 dòng cần sửa/)).toBeInTheDocument();
      expect(submit).toHaveBeenCalledTimes(3);
      expect(foot().getByRole('button', { name: 'Gửi 2 dòng' })).toBeInTheDocument();
    });

    it('lượt 2 trả 401: gọi onAuthLost, lượt 1 đã rời nháp', async () => {
      seed(650);
      vi.spyOn(apiClient.kpi, 'submit')
        .mockImplementationOnce(async (rows) => okAll(rows))
        .mockRejectedValueOnce(new ApiError('UNAUTHENTICATED', 401, 'Hết phiên'));
      const { view } = await sendAll(650);
      await waitFor(() => expect(view.value.leave).toHaveBeenCalled());
      expect(foot().getByRole('button', { name: 'Gửi 350 dòng' })).toBeInTheDocument();
      expect(screen.queryByText(/Hết phiên/)).not.toBeInTheDocument();
    });
  });

  describe('Xóa toàn bộ nháp', () => {
    function seed3() {
      const rows = [1, 2, 3].map((n) => ({ rowId: `row-0000000${n}`, ticket: `Ticket dòng ${n}`, kenh: '', phanLoai: '', noiDung: '' }));
      localStorage.setItem('ts24-htkh:kpi-draft:u1', JSON.stringify(rows));
      renderWithUser(<KpiEntryScreen />, USER);
    }

    it('hỏi xác nhận, Hủy giữ nguyên', async () => {
      seed3();
      fireEvent.click(await screen.findByRole('button', { name: 'Xóa toàn bộ nháp' }));
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByRole('heading', { name: 'Xóa 3 dòng nháp?' })).toBeInTheDocument();
      expect(within(dialog).getByText('Các dòng này chưa được gửi báo cáo và sẽ mất, không khôi phục được. Hãy gửi báo cáo trước nếu cần.')).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Xóa nháp' })).toHaveClass('btn-danger');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
      expect(JSON.parse(localStorage.getItem('ts24-htkh:kpi-draft:u1')!)).toHaveLength(3);
      expect(screen.getByRole('button', { name: 'Gửi 3 dòng' })).toBeEnabled();
    });

    it('Xóa nháp làm bảng trống', async () => {
      seed3();
      fireEvent.click(await screen.findByRole('button', { name: 'Xóa toàn bộ nháp' }));
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa nháp' }));
      await waitFor(() => expect(screen.queryByLabelText('Ticket dòng 1')).not.toBeInTheDocument());
      expect(screen.queryByRole('button', { name: /^Gửi/ })).toBeNull();
      expect(localStorage.getItem('ts24-htkh:kpi-draft:u1')).toBe('[]');
    });
  });
});

describe('nhập bằng bàn phím và nhân bản', () => {
  const blank = (n: number) => ({ rowId: `row-${String(n).padStart(8, '0')}`, ticket: '', kenh: '', phanLoai: '', noiDung: '' });
  const full = (n: number) => ({ ...blank(n), ticket: `TICKET/${n}`, kenh: 'Email Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: `Việc ${n}` });
  const open = (rows: object[]) => {
    localStorage.setItem('ts24-htkh:kpi-draft:u1', JSON.stringify(rows));
    renderWithUser(<KpiEntryScreen />, USER);
  };
  const ticket = (n: number) => screen.getByLabelText(`Ticket dòng ${n}`);
  const enter = (n: number, init: object = {}) => fireEvent.keyDown(screen.getByLabelText(`Nội dung dòng ${n}`), { key: 'Enter', ...init });
  const count = () => screen.getAllByLabelText(/^Ticket dòng/).length;

  it('+ Thêm dòng đưa focus vào Ticket dòng mới', async () => {
    await openWithRow();
    expect(ticket(1)).toHaveFocus();
  });

  it('Enter ở Nội dung dòng cuối thêm dòng và focus Ticket; ở dòng giữa chỉ sang dòng dưới', () => {
    open([full(1)]);
    enter(1);
    expect(count()).toBe(2);
    expect(ticket(2)).toHaveFocus();
    enter(1);
    expect(count()).toBe(2);
    expect(ticket(2)).toHaveFocus();
  });

  it('Shift+Enter và Enter khi đang gõ dấu không thêm dòng', () => {
    open([full(1)]);
    enter(1, { shiftKey: true });
    enter(1, { isComposing: true });
    expect(count()).toBe(1);
  });

  it('Nhân bản: dòng mới ngay dưới, giữ nội dung, Ticket trống và có focus', () => {
    open([full(1), full(2)]);
    fireEvent.click(screen.getByRole('button', { name: 'Nhân bản dòng 1' }));
    expect(count()).toBe(3);
    expect(ticket(2)).toHaveValue('');
    expect(ticket(2)).toHaveFocus();
    expect(screen.getByLabelText('Nội dung dòng 2')).toHaveValue('Việc 1');
    expect(screen.getByLabelText('Kênh - Tình trạng dòng 2')).toHaveValue('Email Hoàn Thành');
    expect(ticket(3)).toHaveValue('TICKET/2');
  });

  it('đủ 1000 dòng: Enter và Nhân bản không thêm', () => {
    open(Array.from({ length: 1000 }, (_, i) => blank(i)));
    fireEvent.keyDown(document.querySelector('tbody tr:last-child textarea')!, { key: 'Enter' });
    const copy = document.querySelector<HTMLButtonElement>('button[aria-label="Nhân bản dòng 1"]')!;
    expect(copy).toBeDisabled();
    fireEvent.click(copy);
    expect(document.querySelectorAll('tbody tr')).toHaveLength(1000);
  });

  it('xóa dòng trống: mất ngay, không hỏi; focus sang dòng kế, hết dòng về + Thêm dòng', () => {
    open([blank(1), full(2)]);
    fireEvent.click(screen.getByRole('button', { name: 'Xóa dòng 1' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(count()).toBe(1);
    expect(ticket(1)).toHaveValue('TICKET/2');
    expect(ticket(1)).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa dòng 1' }));
    expect(screen.getByRole('dialog', { name: 'Xóa dòng 1?' })).toBeInTheDocument();
  });

  it('xóa dòng có nội dung: hỏi trước; Hủy giữ, Xóa dòng mới xóa và focus về + Thêm dòng', async () => {
    open([{ ...blank(1), noiDung: 'Hướng dẫn' }]);
    const del = () => fireEvent.click(screen.getByRole('button', { name: 'Xóa dòng 1' }));
    del();
    const dialog = screen.getByRole('dialog', { name: 'Xóa dòng 1?' });
    expect(dialog).toHaveTextContent('Hướng dẫn. Dòng này chưa gửi và không khôi phục được.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(count()).toBe(1);
    del();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa dòng' }));
    await waitFor(() => expect(screen.queryByLabelText('Ticket dòng 1')).toBeNull());
    await waitFor(() => expect(screen.getByRole('button', { name: '+ Thêm dòng' })).toHaveFocus());
  });
});

describe('kiểm trước khi gửi', () => {
  const mk = (n: number, over: object = {}) => ({
    rowId: `row-${String(n).padStart(8, '0')}`, ticket: `TICKET/${n}`, kenh: 'Email Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'Hướng dẫn', ...over,
  });
  const open = (rows: object[]) => {
    localStorage.setItem('ts24-htkh:kpi-draft:u1', JSON.stringify(rows));
    renderWithUser(<KpiEntryScreen />, USER);
  };
  const send = (n: number) => fireEvent.click(screen.getByRole('button', { name: `Gửi ${n} dòng` }));

  it('3 đúng 2 sai: hộp ghi rõ dòng ở lại, API chỉ nhận dòng đúng', async () => {
    const submit = vi.spyOn(apiClient.kpi, 'submit').mockImplementation(async (rows) => ({
      createdAt: '2026-12-22T02:00:00Z',
      results: (rows as { rowId: string }[]).map((r) => ({ rowId: r.rowId, status: 'ok' as const })),
    }));
    open([mk(1), mk(2, { ticket: '2' }), mk(3), mk(4, { kenh: '' }), mk(5)]);
    send(5);
    const dialog = screen.getByRole('dialog', { name: 'Gửi 3 dòng?' });
    expect(within(dialog).getByText('2 dòng chưa đủ thông tin sẽ ở lại để sửa: dòng 2, 4.')).toHaveClass('key');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi 3 dòng' }));
    await waitFor(() => expect(screen.getAllByLabelText(/^Ticket dòng/)).toHaveLength(2));
    expect((submit.mock.calls[0]![0] as { ticket: string }[]).map((r) => r.ticket)).toEqual(['TICKET/1', 'TICKET/3', 'TICKET/5']);
    expect(screen.getByText('2 dòng cần sửa trước khi gửi: dòng 1, 2.')).toBeInTheDocument();
  });

  it('mọi dòng sai: không mở hộp, không gọi API, focus ô sai đầu tiên', () => {
    const submit = vi.spyOn(apiClient.kpi, 'submit');
    open([mk(1, { phanLoai: '', noiDung: '' }), mk(2, { ticket: '' })]);
    send(2);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Phân loại dòng 1')).toHaveFocus();
    expect(screen.getByText('Chưa chọn phân loại')).toBeInTheDocument();
    expect(screen.queryByText(/không hợp lệ/)).toBeNull();
  });

  it('quá 10 dòng sai: liệt kê 10 số rồi "và n dòng khác"', () => {
    open([mk(1), ...Array.from({ length: 12 }, (_, i) => mk(i + 2, { ticket: '' }))]);
    send(13);
    expect(within(screen.getByRole('dialog')).getByText('12 dòng chưa đủ thông tin sẽ ở lại để sửa: dòng 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 và 2 dòng khác.')).toBeInTheDocument();
  });

  it('server trả lỗi: banner trước bảng, nút Tới dòng n focus ô sai; sửa xong banner mất', async () => {
    vi.spyOn(apiClient.kpi, 'submit').mockImplementation(async (rows) => ({
      createdAt: '2026-12-22T02:00:00Z',
      results: (rows as { rowId: string }[]).map((r, i) =>
        i === 1 ? { rowId: r.rowId, status: 'error' as const, errors: [{ field: 'noiDung', message: 'Nội dung bị từ chối' }] } : { rowId: r.rowId, status: 'ok' as const },
      ),
    }));
    open([mk(1), mk(2)]);
    send(2);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gửi 2 dòng' }));
    const banner = await screen.findByText('1 dòng cần sửa trước khi gửi: dòng 1.');
    expect(banner.compareDocumentPosition(screen.getByRole('table'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    fireEvent.click(screen.getByRole('button', { name: 'Tới dòng 1' }));
    const cell = screen.getByLabelText('Nội dung dòng 1');
    expect(cell).toHaveFocus();
    fireEvent.change(cell, { target: { value: 'Sửa lại' } });
    expect(screen.queryByText(/cần sửa/)).toBeNull();
  });

  const file = async (rows: object[]) => {
    vi.spyOn(apiClient.kpi, 'readExcel').mockResolvedValue({ rows, unmatched: 1 } as never);
    fireEvent.change(screen.getByLabelText('Chọn file Excel'), { target: { files: [new File(['x'], 'a.xlsx')] } });
  };
  const row = (over: object) => ({ ticket: 'TICKET/7', kenh: 'Email Hoàn Thành', phanLoai: 'Hỗ trợ sử dụng', noiDung: 'X', ...over });

  it('nhập Excel có dòng thiếu Kênh: focus ô thiếu đầu tiên', async () => {
    open([]);
    await file([row({}), row({ kenh: '' })]);
    await waitFor(() => expect(screen.getByLabelText('Kênh - Tình trạng dòng 2')).toHaveFocus());
  });

  it('nhập Excel có dòng thiếu: ô thiếu báo lỗi ngay, câu tổng chỉ tới dòng đó, dòng đủ thì không', async () => {
    open([]);
    await file([row({}), row({ kenh: '', noiDung: '' })]);
    const kenh = await screen.findByLabelText('Kênh - Tình trạng dòng 2');
    await waitFor(() => expect(kenh).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByLabelText('Nội dung dòng 2')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Kênh - Tình trạng dòng 1')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByRole('alert')).toHaveTextContent('1 dòng cần sửa trước khi gửi: dòng 2.');
  });

  it('câu lỗi gắn với ô bằng aria-describedby; chỉ câu tổng là alert', async () => {
    open([]);
    await file([row({ kenh: '' })]);
    const kenh = await screen.findByLabelText('Kênh - Tình trạng dòng 1');
    await waitFor(() => expect(kenh).toHaveAccessibleDescription(/\S/));
    expect(kenh.parentElement).toHaveTextContent(document.getElementById(kenh.getAttribute('aria-describedby')!)!.textContent!);
    expect(screen.getByLabelText('Ticket dòng 1')).not.toHaveAttribute('aria-describedby');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('ô Ticket có gợi ý định dạng; chân bảng nói phím Enter', () => {
    open([mk(1)]);
    expect(screen.getByLabelText('Ticket dòng 1')).toHaveAttribute('placeholder', 'TICKET/123456');
    expect(screen.getByText('Enter: sang dòng dưới · Shift+Enter: xuống dòng · Ctrl+Enter: gửi')).toHaveClass('key-hint');
  });

  it('gửi lỗi: hộp thoại đóng thì tới câu lỗi', async () => {
    vi.spyOn(apiClient.kpi, 'submit').mockRejectedValue(new ApiError('NETWORK', 0, 'Mất kết nối'));
    open([mk(1)]);
    fireEvent.click(screen.getByRole('button', { name: 'Gửi 1 dòng' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gửi 1 dòng' }));
    await waitFor(() => expect(screen.getByText(/Mất kết nối/)).toHaveFocus());
  });

  it('mất mạng: nói rõ nháp còn, nguyên nhân và gửi lại không bị tính hai lần', async () => {
    vi.spyOn(apiClient.kpi, 'submit').mockRejectedValue(new TypeError('Failed to fetch'));
    open([mk(1)]);
    fireEvent.click(screen.getByRole('button', { name: 'Gửi 1 dòng' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gửi 1 dòng' }));
    const text = 'Gửi chưa xong 1 dòng, nháp vẫn còn trên máy này. Không kết nối được máy chủ, hãy kiểm tra mạng. Bấm Gửi để thử lại, dòng đã ghi nhận không bị tính hai lần.';
    await waitFor(() => expect(screen.getByText(text)).toHaveFocus());
  });

  it('Ctrl+Enter ở ô bất kỳ mở hộp Gửi, không nhảy dòng', () => {
    open([mk(1), mk(2)]);
    for (const label of ['Ticket dòng 1', 'Nội dung dòng 2']) {
      fireEvent.keyDown(screen.getByLabelText(label), { key: 'Enter', ctrlKey: true });
      const dialog = screen.getByRole('dialog', { name: 'Gửi 2 dòng?' });
      expect(screen.getAllByLabelText(/^Ticket dòng/)).toHaveLength(2);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    }
  });

  it('lượt 1 đạt, lượt 2 lỗi: focus tới câu Đã gửi x/y', async () => {
    vi.spyOn(apiClient.kpi, 'submit')
      .mockImplementationOnce(async (rows) => ({
        createdAt: '2026-11-19T02:42:00.000Z',
        results: (rows as { rowId: string }[]).map((x) => ({ rowId: x.rowId, status: 'ok' as const })),
      }))
      .mockRejectedValueOnce(new ApiError('NETWORK', 0, 'Mất kết nối'));
    open(Array.from({ length: 301 }, (_, i) => mk(i + 1)));
    fireEvent.click(screen.getByText('Gửi 301 dòng', { selector: 'button' }));
    fireEvent.click(within(document.querySelector('dialog')!).getByText('Gửi 301 dòng', { selector: 'button' }));
    // 301 dòng vẽ lại lâu: máy CI bận thì focus tới sau hơn 1 giây mặc định.
    await waitFor(() => expect(screen.getByText(/^Đã gửi 300\/301 dòng\./)).toHaveFocus(), { timeout: 10_000 });
  }, 15_000);

  it('gửi hết nháp: nút Gửi mất, focus về Thêm dòng', async () => {
    vi.spyOn(apiClient.kpi, 'submit').mockImplementation(async (rows) => ({
      createdAt: '2026-11-19T02:42:00.000Z',
      results: (rows as { rowId: string }[]).map((x) => ({ rowId: x.rowId, status: 'ok' as const })),
    }));
    open([mk(1)]);
    const send = screen.getByRole('button', { name: 'Gửi 1 dòng' });
    send.focus();
    fireEvent.click(send);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gửi 1 dòng' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '+ Thêm dòng' })).toHaveFocus());
  });

  it('cộng dồn qua hộp thoại: đóng xong vẫn focus ô thiếu', async () => {
    open([mk(1)]);
    await file([row({ phanLoai: '' })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Cộng dồn' }));
    await waitFor(() => expect(screen.getByLabelText('Phân loại dòng 2')).toHaveFocus());
  });

  it('0 dòng: hiện hướng dẫn, không có Xóa toàn bộ nháp', () => {
    open([]);
    expect(screen.getByText('Chưa có dòng nào')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Xóa toàn bộ nháp' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Gửi/ })).toBeNull();
  });
});

it('dòng cuối trống hẳn (vừa Enter): không gửi, không báo lỗi, vẫn ở lại', async () => {
  const submit = vi.spyOn(apiClient.kpi, 'submit').mockImplementation(async (rows) => ({
    createdAt: '2026-11-19T02:42:00.000Z',
    results: (rows as { rowId: string }[]).map((r) => ({ rowId: r.rowId, status: 'ok' as const })),
  }));
  await openWithRow();
  fillRow(1, 'TICKET/1');
  fireEvent.keyDown(screen.getByLabelText('Nội dung dòng 1'), { key: 'Enter' });
  fireEvent.click(screen.getByRole('button', { name: 'Gửi 2 dòng' }));
  const dialog = screen.getByRole('dialog');
  expect(dialog).not.toHaveTextContent('chưa đủ thông tin');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi 1 dòng' }));
  await waitFor(() => expect(screen.queryByLabelText('Ticket dòng 2')).toBeNull());
  expect(submit.mock.calls[0]![0]).toHaveLength(1);
  expect(screen.getByLabelText('Ticket dòng 1')).toHaveValue('');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('gõ ở dòng 2: chỉ dòng 2 render lại', async () => {
  await openWithRow();
  for (let i = 0; i < 2; i++) fireEvent.click(screen.getByRole('button', { name: '+ Thêm dòng' }));
  const perRow = vi.spyOn(KENH, 'map'); // mỗi lần vẽ một dòng dựng danh sách Kênh đúng một lần
  fireEvent.change(screen.getByLabelText('Nội dung dòng 2'), { target: { value: 'a' } });
  expect(screen.getByLabelText('Nội dung dòng 2')).toHaveValue('a');
  expect(perRow).toHaveBeenCalledTimes(1);
});

it('xóa dòng 1: dòng dưới lên số, Nhân bản và Xóa vẫn đúng dòng của nó', async () => {
  await openWithRow();
  fireEvent.click(screen.getByRole('button', { name: '+ Thêm dòng' }));
  fillRow(2, 'TICKET/2');
  fireEvent.click(screen.getByRole('button', { name: 'Xóa dòng 1' })); // dòng trống: xóa ngay
  fireEvent.click(screen.getByRole('button', { name: 'Nhân bản dòng 1' }));
  expect(screen.getByLabelText('Nội dung dòng 2')).toHaveValue('Hướng dẫn khách');
  fireEvent.click(screen.getByRole('button', { name: 'Xóa dòng 1' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('TICKET/2');
});
