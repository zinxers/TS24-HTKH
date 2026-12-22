'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Hẹn focus vào phần tử (theo id) chưa có trên màn hình: vẽ xong thì focus.
 * Đang mở hộp thoại thì phần tử ngoài không nhận focus: truyền `finalFocus` cho ConfirmDialog để focus lúc hộp thoại đóng.
 */
export function useFocusNext() {
  const next = useRef<string | null>(null);
  const finalFocus = useCallback(() => {
    const el = next.current ? document.getElementById(next.current) : null;
    next.current = null;
    return el;
  }, []);
  useEffect(() => {
    if (next.current && !document.querySelector('dialog[open]')) finalFocus()?.focus();
  });
  const focusNext = useCallback((id: string) => {
    next.current = id;
  }, []);
  return { focusNext, finalFocus };
}
