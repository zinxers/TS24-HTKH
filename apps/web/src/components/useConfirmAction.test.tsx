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
});
