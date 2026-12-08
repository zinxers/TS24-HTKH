'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

/**
 * Khi `active`: đóng tab/tải lại hỏi bằng `beforeunload`; bấm link nội bộ thì giữ lại `href` để trang hỏi bằng
 * `ConfirmDialog` (bắt ở pha capture trên document, trước handler của Next `<Link>`).
 */
export function useLeaveGuard(active: boolean) {
  const router = useRouter();
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = ''; // trình duyệt cũ cần gán returnValue mới hỏi
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!(a instanceof HTMLAnchorElement) || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return; // link ngoài: beforeunload lo
      e.preventDefault();
      e.stopPropagation();
      setHref(url.pathname + url.search + url.hash);
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [active]);

  return {
    href,
    stay: () => setHref(null),
    leave: () => {
      if (href) router.push(href);
      setHref(null);
    },
  };
}
