import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

/**
 * Trạng thái menu kéo xuống: Esc đóng và trả focus về nút; mũi tên lên/xuống chuyển mục
 * `[role^=menuitem]`; không đủ chỗ bên dưới thì mở lên trên; Tab, bấm ra ngoài, cuộn trang (hoặc khung chứa nút) hoặc đổi cỡ cửa sổ thì đóng.
 */
export function usePopover(width: number) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [container, setContainer] = useState<Element | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = pos !== null;

  // Menu cao hơn khoảng trống dưới nút (nút ở chân thanh bên, hàng cuối bảng): lật lên trên.
  useLayoutEffect(() => {
    if (!open) return;
    const height = menuRef.current!.offsetHeight;
    const r = triggerRef.current!.getBoundingClientRect();
    if (r.bottom + 4 + height > window.innerHeight - 8) setPos((p) => p && { ...p, top: Math.max(8, r.top - 4 - height) });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    menuRef.current!.querySelector<HTMLElement>('[role^=menuitem]')?.focus();
    const dismiss = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node) && !triggerRef.current?.contains(e.target as Node)) setPos(null);
    };
    const onResize = () => setPos(null);
    const onScroll = (e: Event) => {
      // Ô nhập có chữ dài tự cuộn khi mất focus: nút không dời chỗ nên menu vẫn mở.
      if (e.target instanceof Element && !e.target.contains(triggerRef.current)) return;
      setPos(null);
    };
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  function close() {
    setPos(null);
    triggerRef.current?.focus();
  }

  function toggle() {
    if (open) return close();
    const trigger = triggerRef.current!;
    // Phần tử cha còn đang trượt lên (hiệu ứng hiện dần, motion.css): cho chạy xong ngay để đo đúng chỗ, menu không lệch.
    for (const a of document.getAnimations?.() ?? []) {
      const target = (a.effect as KeyframeEffect | null)?.target;
      if (target?.contains(trigger)) a.finish();
    }
    const r = trigger.getBoundingClientRect();
    // Trong <dialog> modal (ngăn kéo mobile), mọi thứ ngoài dialog bị trơ nên menu phải nằm trong dialog.
    setContainer(trigger.closest('dialog') ?? document.body);
    setPos({ top: r.bottom + 4, left: Math.max(8, r.right - width) });
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      return close();
    }
    if (e.key === 'Tab') {
      // Menu nằm cuối body (portal): đưa focus về nút trước để Tab mặc định đi tiếp từ nút, không nhảy về đầu trang.
      triggerRef.current?.focus();
      return setPos(null);
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...menuRef.current!.querySelectorAll<HTMLElement>('[role^=menuitem]')];
    const i = all.indexOf(document.activeElement as HTMLElement);
    all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus();
  }

  return { open, pos, container: container!, triggerRef, menuRef, toggle, close, onKeyDown };
}
