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

  it('giá trị không còn trong danh sách được đánh dấu', async () => {
    vi.spyOn(apiClient.ts24, 'options').mockResolvedValue({ items: ITEMS, truncated: false });
    const { btn } = setup({ value: P(77, 'Cũ') });
    await act(async () => fireEvent.click(btn));
    await waitFor(() => expect(btn).toHaveTextContent('Cũ (không còn trên TS24)'));
  });
});
