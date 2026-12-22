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

/** Khung cảnh báo bản nháp; chỉ cảnh báo, không chặn lưu hay công bố. */
export function ScheduleWarnings({
  warnings,
  plan,
}: {
  warnings: ScheduleWarning[];
  plan: SchedulePlan;
}) {
  if (!warnings.length) return null;
  return (
    <section className="sch-warn" aria-label="Cảnh báo lịch">
      <p>
        <b>{warnings.length} cảnh báo</b> (không chặn công bố)
      </p>
      <ul>
        {warnings.map((w, i) => (
          <li key={i}>
            <button type="button" className="text-btn" onClick={() => jump(target(w))}>
              {warningText(w, plan)}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
