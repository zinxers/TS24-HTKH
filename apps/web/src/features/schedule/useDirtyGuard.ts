'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

/**
 * Khi `dirty`: đóng tab/tải lại thì trình duyệt hỏi; bấm link trong app thì chặn và gọi `ask(go)`,
 * `go` đi tiếp tới link đó.
 */
export function useDirtyGuard(dirty: boolean, ask: (go: () => void) => void) {
  const router = useRouter();
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  });

  useEffect(() => {
    if (!dirty) return;
    let leaving = false;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onUnload);
    // Chuyển trang trong app (Link) không phát beforeunload: chặn link nội bộ, hỏi trước.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.('a[href]');
      if (!(a instanceof HTMLAnchorElement) || leaving) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
      if (new URL(a.href, location.href).origin !== location.origin) return;
      e.preventDefault();
      e.stopPropagation();
      latest.current(() => {
        // Link đã bị gỡ (bảng lệnh Ctrl+K đóng lại): click sẽ tải lại cả trang và trình duyệt hỏi lần nữa.
        if (!a.isConnected) return router.push(a.pathname + a.search + a.hash);
        leaving = true;
        a.click();
        leaving = false;
      });
    };
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty, router]);
}
