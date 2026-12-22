import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../lib/api-client';
import { useConfirmAction } from './useConfirmAction';

const action = (run: () => Promise<void>) => ({ title: 'T', message: 'M', confirmLabel: 'OK', run });

describe('useConfirmAction', () => {
  it('ask mở hộp, chưa chạy; xác nhận mới chạy rồi đóng', async () => {
    const run = vi.fn(async () => {});
    const { result } = renderHook(() => useConfirmAction(vi.fn()));
    act(() => result.current.ask(action(run)));
    expect(result.current.dialogProps.open).toBe(true);
    expect(run).not.toHaveBeenCalled();
    await act(async () => result.current.dialogProps.onConfirm());
    expect(run).toHaveBeenCalledTimes(1);
    expect(result.current.dialogProps.open).toBe(false);
  });

  it('Hủy thì không chạy', () => {
    const run = vi.fn(async () => {});
    const { result } = renderHook(() => useConfirmAction(vi.fn()));
    act(() => result.current.ask(action(run)));
    act(() => result.current.dialogProps.onCancel());
    expect(result.current.dialogProps.open).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('401 gọi onAuthLost, lỗi khác hiện error', async () => {
    const lost = vi.fn();
    const { result } = renderHook(() => useConfirmAction(lost));
    act(() => result.current.ask(action(async () => Promise.reject(new ApiError('AUTH', 401, 'Hết phiên')))));
    await act(async () => result.current.dialogProps.onConfirm());
    expect(lost).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
    act(() => result.current.ask(action(async () => Promise.reject(new ApiError('VALIDATION', 400, 'Sai dữ liệu')))));
    await act(async () => result.current.dialogProps.onConfirm());
    expect(result.current.error).toBe('Sai dữ liệu');
  });

  it('chuyển nhãn Hủy, đoạn nhấn mạnh; nút phụ chạy alt.run và không chạy run', async () => {
    const run = vi.fn(async () => {});
    const alt = vi.fn(async () => {});
    const { result } = renderHook(() => useConfirmAction(vi.fn()));
    act(() => result.current.ask({ ...action(run), cancelLabel: 'Ở lại', highlight: 'Chú ý', alt: { label: 'Lưu nháp', run: alt } }));
    expect(result.current.dialogProps).toMatchObject({ cancelLabel: 'Ở lại', highlight: 'Chú ý', altLabel: 'Lưu nháp' });
    await act(async () => result.current.dialogProps.onAlt!());
    expect(alt).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
    expect(result.current.dialogProps.open).toBe(false);
  });

  it('alt.run lỗi 409 thì hiện error, 401 gọi onAuthLost', async () => {
    const lost = vi.fn();
    const { result } = renderHook(() => useConfirmAction(lost));
    const askAlt = (e: ApiError) => act(() => result.current.ask({ ...action(async () => {}), alt: { label: 'Lưu', run: () => Promise.reject(e) } }));
    askAlt(new ApiError('CONFLICT', 409, 'Người khác vừa sửa'));
    await act(async () => result.current.dialogProps.onAlt!());
    expect(result.current.error).toBe('Người khác vừa sửa');
    askAlt(new ApiError('AUTH', 401, 'Hết phiên'));
    await act(async () => result.current.dialogProps.onAlt!());
    expect(lost).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
  });
});
