import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AvatarDialog } from './AvatarDialog';
import { resizeAvatar } from './resize-image';

vi.mock('./resize-image', () => ({ resizeAvatar: vi.fn() }));

const resize = vi.mocked(resizeAvatar);
const BLOB = new Blob(['x'], { type: 'image/jpeg' });
const FILE = new File(['x'], 'a.png', { type: 'image/png' });
const props = { onError: vi.fn(), onCancel: vi.fn(), onSave: vi.fn(), onRemove: vi.fn() };
const show = (avatarKey: string | null = null, error: string | null = null) => (
  <AvatarDialog user={{ id: 'u1', fullName: 'Lê Một', avatarKey }} error={error} busy={false} {...props} />
);
const save = () => screen.getByRole('button', { name: 'Lưu' });
const preview = () => document.querySelector('.avatar img');
const pick = () => fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [FILE] } });

beforeEach(() => {
  vi.resetAllMocks();
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.restoreAllMocks());

describe('AvatarDialog', () => {
  it('chưa chọn: "Lưu" tắt, có gợi ý; chưa có ảnh thì không có "Gỡ ảnh"', () => {
    render(show());
    expect(save()).toBeDisabled();
    expect(screen.getByText('Ảnh được cắt vuông ở giữa.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gỡ ảnh' })).not.toBeInTheDocument();
  });

  it('có ảnh: hiện ảnh hiện tại, "Gỡ ảnh" gọi onRemove', () => {
    render(show('k1'));
    expect(preview()).toHaveAttribute('src', '/api/v1/users/u1/avatar?v=k1');
    fireEvent.click(screen.getByRole('button', { name: 'Gỡ ảnh' }));
    expect(props.onRemove).toHaveBeenCalled();
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('"Chọn ảnh" mở hộp chọn file', () => {
    render(show());
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    fireEvent.click(screen.getByRole('button', { name: 'Chọn ảnh' }));
    expect(click).toHaveBeenCalled();
  });

  it('chọn xong chỉ xem trước; gửi form mới gọi onSave với ảnh đã thu', async () => {
    resize.mockResolvedValue(BLOB);
    render(show('k1'));
    pick();
    await waitFor(() => expect(preview()).toHaveAttribute('src', 'blob:1'));
    expect(resize).toHaveBeenCalledWith(FILE);
    expect(props.onSave).not.toHaveBeenCalled();
    expect(save()).toBeEnabled();
    fireEvent.submit(save().closest('form')!);
    expect(props.onSave).toHaveBeenCalledWith(BLOB);
  });

  it('ảnh không đọc được: báo qua onError, "Lưu" vẫn tắt', async () => {
    resize.mockRejectedValue(new Error('Không đọc được ảnh, hãy chọn ảnh khác'));
    render(show());
    pick();
    await waitFor(() => expect(props.onError).toHaveBeenLastCalledWith('Không đọc được ảnh, hãy chọn ảnh khác'));
    expect(save()).toBeDisabled();
  });

  it('chọn ảnh mới xóa lỗi cũ; lỗi API hiện trong hộp và giữ ảnh đã chọn', async () => {
    resize.mockResolvedValue(BLOB);
    const { rerender } = render(show());
    pick();
    await waitFor(() => expect(preview()).toHaveAttribute('src', 'blob:1'));
    expect(props.onError).toHaveBeenLastCalledWith(null);
    rerender(show(null, 'Lỗi máy chủ'));
    expect(screen.getByRole('alert')).toHaveTextContent('Lỗi máy chủ');
    expect(preview()).toHaveAttribute('src', 'blob:1');
    expect(save()).toBeEnabled();
  });

  it('chọn hai ảnh liên tiếp: giữ ảnh chọn sau dù ảnh trước xong muộn', async () => {
    const late = new Blob(['cũ'], { type: 'image/jpeg' });
    let finishFirst!: (b: Blob) => void;
    resize.mockReturnValueOnce(new Promise((r) => (finishFirst = r))).mockResolvedValueOnce(BLOB);
    render(show());
    pick();
    pick();
    await waitFor(() => expect(save()).toBeEnabled());
    await act(async () => finishFirst(late));
    fireEvent.submit(save().closest('form')!);
    expect(props.onSave).toHaveBeenCalledWith(BLOB);
  });

  it('hủy hộp chọn file: giữ nguyên ảnh đã chọn', async () => {
    resize.mockResolvedValue(BLOB);
    render(show());
    pick();
    await waitFor(() => expect(save()).toBeEnabled());
    const input = document.querySelector('input[type=file]')!;
    fireEvent.change(input, { target: { files: [] } });
    // Trình duyệt bắn `cancel` nổi bọt từ input; hộp thoại không được hiểu là Esc.
    fireEvent(input, new Event('cancel', { bubbles: true }));
    expect(props.onCancel).not.toHaveBeenCalled();
    expect(preview()).toHaveAttribute('src', 'blob:1');
    expect(save()).toBeEnabled();
    expect(resize).toHaveBeenCalledTimes(1);
  });

  it('đổi ảnh và đóng hộp đều thu hồi URL xem trước', async () => {
    resize.mockResolvedValueOnce(BLOB).mockResolvedValueOnce(new Blob(['y']));
    const { unmount } = render(show());
    pick();
    await waitFor(() => expect(preview()).toHaveAttribute('src', 'blob:1'));
    pick();
    await waitFor(() => expect(preview()).toHaveAttribute('src', 'blob:2'));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1');
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:2');
  });

  it('đóng hộp khi đang thu ảnh: không báo lỗi ra ngoài', async () => {
    let fail!: (e: Error) => void;
    resize.mockReturnValue(new Promise((_r, rej) => (fail = rej)));
    const { unmount } = render(show());
    pick();
    props.onError.mockClear();
    unmount();
    await act(async () => fail(new Error('muộn')));
    expect(props.onError).not.toHaveBeenCalled();
  });
});
