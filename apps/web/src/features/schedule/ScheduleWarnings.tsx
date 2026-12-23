'use client';

import type { SchedulePlan, ScheduleWarning } from '@ts24-htkh/shared';
import { useRef, useState, type SyntheticEvent } from 'react';
import { cellId, headId } from './ScheduleTable';

/** Cảnh báo có người → ô của người đó (lệch 40h: ô T7); không có người → tiêu đề ngày. */
const target = (w: ScheduleWarning): string =>
  w.userId ? cellId(w.userId, w.week, w.day ?? 4) : headId(w.week, w.day ?? 4);

/** Lệch 40h: nêu lý do cụ thể như mẫu. */
export function warningText(w: ScheduleWarning, plan: SchedulePlan): string {
  if (w.kind !== 'hours') return w.message;
  const wk = plan.people.find((p) => p.userId === w.userId)?.weeks[w.week];
  if (!wk) return w.message;
  return `${w.message} (${wk.sat ? 'làm T7 nhưng không OFF chiều' : 'OFF chiều nhưng không làm T7'})`;
}

function jump(id: string) {
  const el = document.getElementById(id);
  el?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  el?.focus();
}

/**
 * Hàng trạng thái trên bảng nháp: cảnh báo (gập, chỉ cảnh báo, không chặn lưu hay công bố) và ô sửa chưa lưu.
 * Luôn có mặt và cao cố định, để sửa ô không đẩy bảng. Danh sách giữ chiều cao lúc vừa mở, dài hơn thì cuộn bên trong.
 */
export function ScheduleWarnings({
  warnings,
  plan,
  editedCount,
  busy,
  onDiscard,
}: {
  warnings: ScheduleWarning[];
  plan: SchedulePlan;
  /** Số ô đã sửa, chưa lưu. */
  editedCount: number;
  busy: boolean;
  onDiscard: () => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [opened, setOpened] = useState(false); // đã mở lần nào: hết cảnh báo cũng giữ khung, không mất chỗ và focus

  function onToggle(e: SyntheticEvent<HTMLDetailsElement>) {
    if (!e.currentTarget.open) return;
    const ul = list.current!;
    ul.style.height = '';
    ul.style.height = `${ul.offsetHeight}px`;
    setOpened(true);
  }

  return (
    <div className="sch-state">
      {warnings.length > 0 || opened ? (
        <details onToggle={onToggle}>
          <summary>
            {warnings.length > 0 ? (
              <span className="sch-chip changed">
                <b>{warnings.length} cảnh báo</b> (không chặn công bố)
              </span>
            ) : (
              <span className="muted">Không có cảnh báo</span>
            )}
          </summary>
          <ul ref={list} className="sch-warn" aria-label="Cảnh báo lịch">
            {warnings.map((w, i) => (
              <li key={i}>
                <button type="button" className="text-btn" onClick={() => jump(target(w))}>
                  {warningText(w, plan)}
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <span className="muted">Không có cảnh báo</span>
      )}
      <div className="sch-edited">
        {editedCount > 0 && (
          <>
            <span className="sch-chip changed">{editedCount} ô sửa chưa lưu</span>
            <button type="button" className="text-btn" disabled={busy} onClick={onDiscard}>
              Bỏ thay đổi
            </button>
          </>
        )}
      </div>
    </div>
  );
}
