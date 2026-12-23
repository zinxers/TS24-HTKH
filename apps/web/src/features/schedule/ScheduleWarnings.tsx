'use client';

import type { SchedulePlan, ScheduleWarning } from '@ts24-htkh/shared';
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
 * Luôn có mặt và cao cố định khi đang gập, để sửa ô không đẩy bảng.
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
  return (
    <div className="sch-state">
      {warnings.length > 0 ? (
        <details>
          <summary>
            <span className="sch-chip changed">
              <b>{warnings.length} cảnh báo</b> (không chặn công bố)
            </span>
          </summary>
          <ul className="sch-warn" aria-label="Cảnh báo lịch">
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
      {editedCount > 0 && (
        <div className="sch-edited">
          <span className="sch-chip changed">{editedCount} ô sửa chưa lưu</span>
          <button type="button" className="text-btn" disabled={busy} onClick={onDiscard}>
            Bỏ thay đổi
          </button>
        </div>
      )}
    </div>
  );
}
