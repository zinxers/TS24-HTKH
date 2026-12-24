import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../../lib/api-client';
import { OdooSelect } from './OdooSelect';
import { clearOdooOptions } from './useOdooOptions';

const P = (id: number, name: string) => ({ id, name });
const ITEMS = [P(1, 'Hỗ trợ'), P(2, 'Lỗi')];

function setup(over: Partial<React.ComponentProps<typeof OdooSelect>> = {}) {
  const onChange = vi.fn();
  const onAuthLost = vi.fn();
  render(<OdooSelect id="x" field="team" value={null} onChange={onChange} onAuthLost={onAuthLost} {...over} />);
  return { onChange, onAuthLost, btn: screen.getByRole('combobox') };
}

describe('OdooSelect', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearOdooOptions();
  });

  it('nạp một lần; lọc không dấu; Enter chọn; Esc đóng', async () => {
    const opt = vi.spyOn(apiClient.ts24, 'options').mockResolvedValue({ items: ITEMS, truncated: false });
    const { btn, onChange } = setup();
    expect(btn).toHaveTextContent('— Chọn —');
    fireEvent.click(btn);
    await screen.findByText('2 mục · nạp từ TS24');
    fireEvent.change(screen.getByLabelText('Lọc'), { target: { value: 'ho tro' } });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Hỗ trợ']);
    fireEvent.keyDown(screen.getByLabelText('Lọc'), { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith(ITEMS[0]);
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(btn);
    fireEvent.keyDown(screen.getByLabelText('Lọc'), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(btn).toHaveFocus();
    fireEvent.click(btn);
    expect(opt).toHaveBeenCalledTimes(1);
  });

  it('truncated: gõ 2 ký tự gọi search, mục ngoài 500 vẫn chọn được', async () => {
    vi.spyOn(apiClient.ts24, 'options').mockResolvedValue({ items: ITEMS, truncated: true });
    const search = vi.spyOn(apiClient.ts24, 'search').mockResolvedValue([P(900, 'abc xa')]);
    const { btn, onChange } = setup();
    fireEvent.click(btn);
    await screen.findByText(/Còn nữa, gõ để tìm trên TS24/);
    fireEvent.change(screen.getByLabelText('Lọc'), { target: { value: 'ab' } });
    await waitFor(() => expect(search).toHaveBeenCalledWith('team', 'ab'));
    fireEvent.click(await screen.findByRole('option', { name: 'abc xa' }));
    expect(onChange).toHaveBeenCalledWith(P(900, 'abc xa'));
  });

  it('lỗi hiện Thử lại và nạp lại được', async () => {
    const opt = vi.spyOn(apiClient.ts24, 'options').mockRejectedValueOnce(new Error('hỏng')).mockResolvedValue({ items: ITEMS, truncated: false });
    fireEvent.click(setup().btn);
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    await screen.findByText('2 mục · nạp từ TS24');
    expect(opt).toHaveBeenCalledTimes(2);
  });

  it('TS24_AUTH gọi onAuthLost', async () => {
    vi.spyOn(apiClient.ts24, 'options').mockRejectedValue(new ApiError('TS24_AUTH', 401, 'hết phiên'));
    const { btn, onAuthLost } = setup();
    fireEvent.click(btn);
    await waitFor(() => expect(onAuthLost).toHaveBeenCalled());
  });

  it('TS24_AUTH rồi đăng nhập lại được: tự nạp lại danh sách', async () => {
    const opt = vi.spyOn(apiClient.ts24, 'options').mockRejectedValueOnce(new ApiError('TS24_AUTH', 401, 'hết phiên')).mockResolvedValue({ items: ITEMS, truncated: false });
    fireEvent.click(setup({ onAuthLost: () => Promise.resolve(true) }).btn);
    await screen.findByText('2 mục · nạp từ TS24');
    expect(opt).toHaveBeenCalledTimes(2);
  });

  it('phản hồi của lần nạp trước khi xóa bộ nhớ về muộn: bị bỏ, lần mở sau nạp lại', async () => {
    let late!: (r: { items: typeof ITEMS; truncated: boolean }) => void;
    const opt = vi.spyOn(apiClient.ts24, 'options').mockReturnValueOnce(new Promise((r) => (late = r))).mockResolvedValue({ items: [P(3, 'Mới')], truncated: false });
    const { btn } = setup();
    fireEvent.click(btn);
    clearOdooOptions();
    await act(async () => late({ items: ITEMS, truncated: false }));
    expect(screen.queryByRole('option', { name: 'Hỗ trợ' })).toBeNull();
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(await screen.findByRole('option', { name: 'Mới' })).toBeInTheDocument();
    expect(opt).toHaveBeenCalledTimes(2);
  });

  it('giá trị không còn trong danh sách được đánh dấu', async () => {
    vi.spyOn(apiClient.ts24, 'options').mockResolvedValue({ items: ITEMS, truncated: false });
    const { btn } = setup({ value: P(77, 'Cũ') });
    await act(async () => fireEvent.click(btn));
    await waitFor(() => expect(btn).toHaveTextContent('Cũ (không còn trên TS24)'));
  });

  it('aria-controls trỏ đúng listbox', async () => {
    vi.spyOn(apiClient.ts24, 'options').mockResolvedValue({ items: ITEMS, truncated: false });
    const { btn } = setup();
    fireEvent.click(btn);
    await screen.findByRole('listbox');
    expect(btn.getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id);
    expect(screen.getByRole('listbox').id).not.toBe('');
  });

  it('đổi onAuthLost inline không gọi lại search; dùng callback mới nhất khi TS24_AUTH', async () => {
    vi.spyOn(apiClient.ts24, 'options').mockResolvedValue({ items: ITEMS, truncated: true });
    const search = vi.spyOn(apiClient.ts24, 'search').mockResolvedValue([]);
    const props = { id: 'x', field: 'team' as const, value: null, onChange: vi.fn() };
    const { rerender } = render(<OdooSelect {...props} onAuthLost={() => {}} />);
    fireEvent.click(screen.getByRole('combobox'));
    await screen.findByText(/Còn nữa/);
    fireEvent.change(screen.getByLabelText('Lọc'), { target: { value: 'ab' } });
    await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
    const latest = vi.fn();
    search.mockRejectedValue(new ApiError('TS24_AUTH', 401, 'hết phiên'));
    rerender(<OdooSelect {...props} onAuthLost={() => latest()} />);
    await new Promise((r) => setTimeout(r, 450));
    expect(search).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText('Lọc'), { target: { value: 'abc' } });
    await waitFor(() => expect(latest).toHaveBeenCalled());
  });

  it('ArrowDown + Enter chọn mục thứ 2, aria-activedescendant đúng', async () => {
    vi.spyOn(apiClient.ts24, 'options').mockResolvedValue({ items: ITEMS, truncated: false });
    const { btn, onChange } = setup();
    fireEvent.click(btn);
    await screen.findByRole('listbox');
    const input = screen.getByLabelText('Lọc');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option')[1]?.id);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith(ITEMS[1]);
  });
});
