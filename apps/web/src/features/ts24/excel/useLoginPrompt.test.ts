import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useLoginPrompt } from './useLoginPrompt';

describe('useLoginPrompt', () => {
  it('hai lần hỏi đồng thời cùng chờ một lần đăng nhập', async () => {
    const { result } = renderHook(() => useLoginPrompt());
    let a!: Promise<boolean>;
    let b!: Promise<boolean>;
    act(() => {
      a = result.current.ask();
      b = result.current.ask();
    });
    expect(result.current.open).toBe(true);
    act(() => result.current.done(true));
    expect(await a).toBe(true);
    expect(await b).toBe(true);
    expect(result.current.open).toBe(false);
    // lần sau hỏi lại được
    let c!: Promise<boolean>;
    act(() => {
      c = result.current.ask();
    });
    act(() => result.current.done(false));
    expect(await c).toBe(false);
  });

  it('rời trang khi hộp đăng nhập đang mở: lời hỏi kết thúc với false, không treo', async () => {
    const { result, unmount } = renderHook(() => useLoginPrompt());
    let a!: Promise<boolean>;
    act(() => {
      a = result.current.ask();
    });
    unmount();
    expect(await a).toBe(false);
  });
});
