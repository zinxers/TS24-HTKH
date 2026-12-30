import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { renderWithUser } from '../../test/render-with-user';
import { installFakeLocks } from '../../test/fake-locks';
import { batchRunning, holdBatchLock } from '../ts24/batch-lock';
import { resizeAvatar } from './resize-image';
import { UserMenu } from './UserMenu';

vi.mock('./resize-image', () => ({ resizeAvatar: vi.fn() }));

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

const USER = { id: 'u1', email: 'nhan.vien.1a@example.com', fullName: 'Lê Văn Một A', role: 'staff' as const, teamId: 't1', avatarKey: null };
/** Chỉ Trưởng phòng được đổi họ tên. */
const HEAD = { ...USER, role: 'head' as const, teamId: null };
const realLocation = window.location;

function rename(to: string) {
  fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Sửa họ tên' }));
  fireEvent.change(screen.getByLabelText('Họ tên'), { target: { value: to } });
  fireEvent.submit(screen.getByRole('dialog', { name: 'Sửa họ tên' }).querySelector('form')!);
  fireEvent.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Lưu' }));
}

beforeEach(() => vi.restoreAllMocks());
afterEach(() => Object.defineProperty(window, 'location', { value: realLocation, configurable: true }));

describe('UserMenu', () => {
  describe('nút trên AppBar', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-14T01:00:00Z')); // 08:00 giờ Việt Nam
    });
    afterEach(() => vi.useRealTimers());

    it('lời chào theo giờ + họ tên, không có vai trò, không caret', () => {
      renderWithUser(<UserMenu />, USER);
      const btn = screen.getByRole('button', { name: 'Tài khoản Lê Văn Một A' });
      expect(btn).toHaveClass('hello');
      expect(btn).toHaveTextContent('Chào buổi sáng');
      expect(btn).toHaveTextContent('Lê Văn Một A');
      expect(btn).not.toHaveTextContent('Nhân Viên');
      expect(btn).not.toHaveTextContent('▾');
    });
  });

  it('có ảnh: nút tài khoản hiện ảnh của mình, tên truy cập không đổi', () => {
    renderWithUser(<UserMenu />, { ...USER, avatarKey: 'k1' });
    const btn = screen.getByRole('button', { name: 'Tài khoản Lê Văn Một A' });
    expect(btn.querySelector('.avatar img')).toHaveAttribute('src', '/api/v1/users/u1/avatar?v=k1');
  });

  it('đổi tên thành công: setMe với tên mới và nút hiện tên mới', async () => {
    const updated = { ...HEAD, fullName: 'Tên Mới' };
    vi.spyOn(apiClient.me, 'updateProfile').mockResolvedValue(updated);
    const { value } = renderWithUser(<UserMenu />, HEAD);
    rename('Tên Mới');
    expect(await screen.findByRole('button', { name: 'Tài khoản Tên Mới' })).toBeInTheDocument();
    expect(value.setMe).toHaveBeenCalledWith(updated);
  });

  it('hết phiên (401) khi sửa tên: tải lại trang', async () => {
    const reload = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...realLocation, reload }, configurable: true });
    vi.spyOn(apiClient.me, 'updateProfile').mockRejectedValue(new ApiError('AUTH', 401, 'hết hạn'));
    renderWithUser(<UserMenu />, HEAD);
    rename('Tên Mới');
    await waitFor(() => expect(reload).toHaveBeenCalled());
  });

  it('đăng xuất lỗi: đóng menu, trả focus về nút và báo lỗi', async () => {
    vi.spyOn(apiClient.auth, 'logout').mockRejectedValue(new ApiError('INTERNAL', 500, 'Lỗi máy chủ'));
    const { value } = renderWithUser(<UserMenu />, USER);
    const btn = screen.getByRole('button', { name: /^Tài khoản / });
    fireEvent.click(btn);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Đăng xuất' }));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(btn).toHaveFocus();
    expect(value.setNotice).toHaveBeenLastCalledWith('Đăng xuất không thành công: Lỗi máy chủ');
  });

  it('menu chỉ chứa mục chọn; họ tên, email và nút Hủy nằm ngoài role=menu', () => {
    renderWithUser(<UserMenu />, USER);
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    const menu = screen.getByRole('menu', { name: 'Tài khoản' });
    expect(within(menu).queryByText(/nhan\.vien\.1a@example\.com/)).not.toBeInTheDocument();
    expect(within(menu).queryByRole('button', { name: 'Hủy' })).not.toBeInTheDocument();
    expect(menu).toHaveAccessibleDescription(/Lê Văn Một A.*nhan\.vien\.1a@example\.com/);
  });
});

describe('UserMenu: ảnh đại diện', () => {
  const BLOB = new Blob(['x'], { type: 'image/jpeg' });
  const confirm = (label: string) =>
    fireEvent.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: label }));
  const openMenu = (item: string) => {
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    fireEvent.click(screen.getByRole('menuitem', { name: item }));
    return screen.getByRole('dialog', { name: item });
  };
  async function pickAndSave() {
    const dialog = openMenu('Ảnh đại diện');
    fireEvent.change(dialog.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'a.png')] } });
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Lưu' })).toBeEnabled());
    fireEvent.submit(dialog.querySelector('form')!);
    return dialog;
  }
  const closed = () => waitFor(() => expect(document.querySelector('input[type=file]')).toBeNull());

  beforeEach(() => {
    vi.mocked(resizeAvatar).mockResolvedValue(BLOB);
    URL.createObjectURL = () => 'blob:1';
    URL.revokeObjectURL = () => {};
  });

  it('Trưởng phòng: mục "Ảnh đại diện" nằm trên "Sửa họ tên"', () => {
    renderWithUser(<UserMenu />, HEAD);
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Ảnh đại diện', 'Sửa họ tên', 'Đổi mật khẩu', 'Đăng xuất']);
  });

  it.each(['staff', 'manager'] as const)('%s: không có mục "Sửa họ tên"', (role) => {
    renderWithUser(<UserMenu />, { ...USER, role });
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Ảnh đại diện', 'Đổi mật khẩu', 'Đăng xuất']);
  });

  it('lưu: xác nhận rồi mới gọi API, setMe, đóng hộp', async () => {
    const updated = { ...USER, avatarKey: 'moi' };
    const set = vi.spyOn(apiClient.me, 'setAvatar').mockResolvedValue(updated);
    const { value } = renderWithUser(<UserMenu />, USER);
    await pickAndSave();
    expect(screen.getByText('Dùng ảnh này làm ảnh đại diện? Đồng nghiệp sẽ thấy ảnh.')).toBeInTheDocument();
    expect(set).not.toHaveBeenCalled();
    confirm('Lưu');
    await closed();
    expect(set).toHaveBeenCalledWith(BLOB);
    expect(value.setMe).toHaveBeenCalledWith(updated);
  });

  it('gỡ: xác nhận rồi mới gọi API, setMe, đóng hộp', async () => {
    const remove = vi.spyOn(apiClient.me, 'removeAvatar').mockResolvedValue(USER);
    const { value } = renderWithUser(<UserMenu />, { ...USER, avatarKey: 'k1' });
    fireEvent.click(within(openMenu('Ảnh đại diện')).getByRole('button', { name: 'Gỡ ảnh' }));
    expect(screen.getByText('Ảnh bị xóa hẳn. Tên của bạn sẽ hiện chữ cái đầu.')).toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();
    confirm('Gỡ ảnh');
    await closed();
    expect(value.setMe).toHaveBeenCalledWith(USER);
  });

  it.each(['Ảnh đại diện', 'Sửa họ tên'])('lỗi API: hiện trong hộp, giữ ảnh đã chọn; mở "%s" sau đó không còn lỗi cũ', async (next) => {
    vi.spyOn(apiClient.me, 'setAvatar').mockRejectedValue(new ApiError('INTERNAL', 500, 'Lỗi máy chủ'));
    const { value } = renderWithUser(<UserMenu />, HEAD);
    const dialog = await pickAndSave();
    confirm('Lưu');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Lỗi máy chủ');
    expect(dialog.querySelector('.avatar img')).toHaveAttribute('src', 'blob:1');
    expect(value.setMe).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    openMenu(next);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('UserMenu: đổi mật khẩu', () => {
  function submit() {
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Đổi mật khẩu' }));
    const form = screen.getByRole('dialog', { name: 'Đổi mật khẩu' });
    for (const [label, value] of [
      ['Mật khẩu hiện tại', 'mat-khau-cu'],
      ['Mật khẩu mới', 'mat-khau-moi'],
      ['Nhập lại mật khẩu mới', 'mat-khau-moi'],
    ] as const) {
      fireEvent.change(within(form).getByLabelText(label), { target: { value } });
    }
    fireEvent.submit(form.querySelector('form')!);
    fireEvent.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Đổi mật khẩu' }));
    return form;
  }

  it.each(['staff', 'manager', 'head'] as const)('%s: đổi được, đóng hộp và báo đã đổi', async (role) => {
    const change = vi.spyOn(apiClient.me, 'changePassword').mockResolvedValue(undefined);
    const { value } = renderWithUser(<UserMenu />, { ...USER, role });
    submit();
    await waitFor(() => expect(screen.queryByLabelText('Mật khẩu hiện tại')).toBeNull());
    expect(change).toHaveBeenCalledWith('mat-khau-cu', 'mat-khau-moi');
    expect(value.setNotice).toHaveBeenCalledWith('Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.');
  });

  it('server từ chối: câu lỗi trong hộp, hộp còn mở', async () => {
    vi.spyOn(apiClient.me, 'changePassword').mockRejectedValue(
      new ApiError('VALIDATION', 400, 'Mật khẩu hiện tại không đúng'),
    );
    const { value } = renderWithUser(<UserMenu />, USER);
    const form = submit();
    expect(await within(form).findByRole('alert')).toHaveTextContent('Mật khẩu hiện tại không đúng');
    expect(value.setNotice).not.toHaveBeenCalled();
  });
});

describe('UserMenu: đăng xuất', () => {
  const DRAFT = 'ts24-htkh:kpi-draft:u1';
  const BATCH = 'ts24-htkh:ts24-last-batch:u1';
  const draft = (n: number) =>
    localStorage.setItem(DRAFT, JSON.stringify(Array.from({ length: n }, (_, i) => ({ rowId: `dong-so-${i}`, ticket: `HT/${i}`, kenh: '', phanLoai: '', noiDung: '' }))));
  const batch = (...states: string[]) =>
    localStorage.setItem(BATCH, JSON.stringify({ b1: { at: '2026-12-22T02:41:00Z', rows: states.map((state, i) => ({ line: i + 2, mst: 'M', khach: '', noiDung: '', state, text: '' })) } }));
  const logoutOk = () => vi.spyOn(apiClient.auth, 'logout').mockResolvedValue(undefined);

  function clickLogout() {
    const view = renderWithUser(<UserMenu />, USER);
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Đăng xuất' }));
    return view;
  }
  const answer = async (name: string) => fireEvent.click(within(await screen.findByRole('dialog', { name: 'Đăng xuất?' })).getByRole('button', { name }));

  beforeEach(() => {
    localStorage.clear();
    replace.mockReset();
  });
  afterEach(() => localStorage.clear());

  it('máy không còn dữ liệu: đăng xuất ngay, không hỏi', async () => {
    const logout = logoutOk();
    clickLogout();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
    expect(logout).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('localStorage bị chặn: vẫn đăng xuất được', async () => {
    const logout = logoutOk();
    draft(1);
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('chặn', 'SecurityError');
    });
    clickLogout();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
    expect(logout).toHaveBeenCalledOnce();
    blocked.mockRestore();
  });

  it('còn nháp và lô có dòng chưa rõ: hỏi, nêu số dòng, nhắc kiểm tra trên TS24, chưa đăng xuất', async () => {
    const logout = logoutOk();
    draft(3);
    batch('unknown', 'err', 'wait', 'wait', 'wait');
    clickLogout();
    const dialog = await screen.findByRole('dialog', { name: 'Đăng xuất?' });
    expect(within(dialog).getByText('Máy này còn 3 dòng KPI chưa gửi và 5 dòng của lô Excel gần nhất.')).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Lô còn dòng chưa rõ: kiểm tra trên TS24 trước khi xóa.');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(logout).not.toHaveBeenCalled();
    await answer('Hủy');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: /^Tài khoản / })).toHaveFocus();
    expect(logout).not.toHaveBeenCalled();
    expect(localStorage.getItem(DRAFT)).not.toBeNull();
  });

  it.each([
    [() => draft(2), 'Máy này còn 2 dòng KPI chưa gửi.'],
    [() => batch('wait'), 'Máy này còn 1 dòng của lô Excel gần nhất.'],
  ])('chỉ còn một loại: bỏ vế bằng 0, không nhắc dòng chưa rõ', async (fill, text) => {
    fill();
    clickLogout();
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).not.toHaveTextContent('chưa rõ');
  });

  it.each([
    ['Xóa và đăng xuất', false],
    ['Giữ và đăng xuất', true],
  ])('"%s": đăng xuất rồi về trang đăng nhập, dữ liệu còn: %s', async (button, kept) => {
    const logout = logoutOk().mockImplementation(async () => {
      expect(localStorage.getItem(DRAFT)).not.toBeNull(); // chỉ xóa sau khi đăng xuất xong
    });
    draft(1);
    batch('wait');
    clickLogout();
    await answer(button);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
    expect(logout).toHaveBeenCalledOnce();
    // Hộp còn mở và khóa tới khi trang đổi: không gõ thêm được vào nháp đang hiện phía sau.
    await new Promise((r) => setTimeout(r, 0));
    for (const b of within(screen.getByRole('dialog', { name: 'Đăng xuất?' })).getAllByRole('button')) expect(b).toBeDisabled();
    expect(localStorage.getItem(DRAFT) !== null).toBe(kept);
    expect(localStorage.getItem(BATCH) !== null).toBe(kept);
  });

  it('"Xóa và đăng xuất" mà đăng xuất lỗi: dữ liệu còn nguyên, báo lỗi, ở lại trang', async () => {
    vi.spyOn(apiClient.auth, 'logout').mockRejectedValue(new ApiError('INTERNAL', 500, 'Lỗi máy chủ'));
    draft(1);
    batch('wait');
    const { value } = clickLogout();
    await answer('Xóa và đăng xuất');
    await waitFor(() => expect(value.setNotice).toHaveBeenLastCalledWith('Đăng xuất không thành công: Lỗi máy chủ'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: /^Tài khoản / })).toHaveFocus();
    expect(localStorage.getItem(DRAFT)).not.toBeNull();
    expect(localStorage.getItem(BATCH)).not.toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it('lô TS24 đang chạy: báo dừng lô, không hỏi, không đăng xuất; lô xong thì như cũ', async () => {
    const uninstall = installFakeLocks();
    const logout = logoutOk();
    draft(1);
    const release = holdBatchLock('draft', USER.id);
    const { value } = clickLogout();
    await waitFor(() =>
      expect(value.setNotice).toHaveBeenCalledWith('Lô TS24 đang chạy. Dừng lô hoặc đợi xong rồi đăng xuất.'),
    );
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: /^Tài khoản / })).toHaveFocus();
    expect(logout).not.toHaveBeenCalled();

    release();
    await waitFor(async () => expect(await batchRunning(USER.id)).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Đăng xuất' }));
    expect(await screen.findByRole('dialog', { name: 'Đăng xuất?' })).toBeInTheDocument();
    uninstall();
  });

  it.each(['Xóa và đăng xuất', 'Giữ và đăng xuất'])('lô bắt đầu ở tab khác khi hộp hỏi đang mở, bấm "%s": không đăng xuất, dữ liệu còn', async (button) => {
    const uninstall = installFakeLocks();
    const logout = logoutOk();
    draft(1);
    const { value } = clickLogout();
    await screen.findByRole('dialog', { name: 'Đăng xuất?' });
    holdBatchLock('excel', USER.id);
    await answer(button);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(value.setNotice).toHaveBeenLastCalledWith('Lô TS24 đang chạy. Dừng lô hoặc đợi xong rồi đăng xuất.');
    expect(logout).not.toHaveBeenCalled();
    expect(localStorage.getItem(DRAFT)).not.toBeNull();
    uninstall();
  });

  it('bấm hai lần liền: chỉ đăng xuất một lần', async () => {
    const logout = logoutOk();
    renderWithUser(<UserMenu />, USER);
    fireEvent.click(screen.getByRole('button', { name: /^Tài khoản / }));
    const item = screen.getByRole('menuitem', { name: 'Đăng xuất' });
    fireEvent.click(item);
    fireEvent.click(item);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
    expect(logout).toHaveBeenCalledOnce();
  });
});
