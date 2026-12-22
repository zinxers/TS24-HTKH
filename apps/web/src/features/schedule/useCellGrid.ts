'use client';

import { useLayoutEffect, useRef, type FocusEvent, type KeyboardEvent } from 'react';

/** Ô đi tới được: nút sửa ca và ô Nghỉ lễ, cả hai mang sẵn `tabIndex={-1}`. */
const CELL = 'tbody [tabindex]';

/**
 * Bảng lịch đang sửa là một điểm Tab, đi giữa các ô bằng phím (mẫu grid của ARIA).
 * Đổi `tabIndex` thẳng trên phần tử, không qua state: bấm phím không render lại cả bảng.
 */
export function useCellGrid(on: boolean) {
  const ref = useRef<HTMLTableElement>(null);
  const activeId = useRef('');

  const activate = (el: HTMLElement) => {
    ref.current!.querySelectorAll<HTMLElement>('tbody [tabindex="0"]').forEach((x) => (x.tabIndex = -1));
    el.tabIndex = 0;
    activeId.current = el.id;
  };

  // Layout effect: không có lúc nào bảng thiếu điểm Tab. Đổi tháng, ngày lễ, nhân sự có thể đã bỏ phần tử đang nhận Tab. Còn ô cùng id thì dùng ô đó.
  useLayoutEffect(() => {
    const table = ref.current;
    if (!on || !table || table.querySelector('tbody [tabindex="0"]')) return;
    const cells = [...table.querySelectorAll<HTMLElement>(CELL)];
    const next = cells.find((c) => c.id === activeId.current) ?? cells[0];
    if (next) activate(next);
  });

  if (!on) return {};
  return {
    ref,
    role: 'grid',
    onFocus: (e: FocusEvent<HTMLElement>) => {
      if (e.target.matches(CELL)) activate(e.target);
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const from = e.target as HTMLElement;
      if (!from.matches(CELL) || e.altKey || e.metaKey || e.shiftKey) return;
      const rows = [...ref.current!.tBodies[0]!.rows]
        .map((r) => [...r.querySelectorAll<HTMLElement>('[tabindex]')])
        .filter((r) => r.length > 0); // dòng tên team không có ô
      const y = rows.findIndex((r) => r.includes(from));
      const row = rows[y]!;
      const x = row.indexOf(from);
      const to = {
        ArrowLeft: row[x - 1],
        ArrowRight: row[x + 1],
        ArrowUp: rows[y - 1]?.[x],
        ArrowDown: rows[y + 1]?.[x],
        Home: (e.ctrlKey ? rows[0]! : row)[0],
        End: (e.ctrlKey ? rows.at(-1)! : row).at(-1),
      };
      if (!(e.key in to) || (e.ctrlKey && e.key.startsWith('Arrow'))) return;
      e.preventDefault(); // cả khi đã ở mép: không cuộn trang
      to[e.key as keyof typeof to]?.focus();
    },
  };
}
