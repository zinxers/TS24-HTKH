import type { PmDay, ScheduleDay, SchedulePlan } from '@ts24-htkh/shared';
import { cellId } from './ScheduleTable';

/**
 * Sửa một ô: T3–T6 đặt/bỏ OFF chiều tuần đó vào ngày ấy; T7 đảo làm/nghỉ.
 * Không tự sửa phần khác để cảnh báo lệch 40h hiện ra cho người sửa thấy.
 */
export function toggleCell(
  plan: SchedulePlan,
  userId: string,
  week: number,
  day: ScheduleDay,
): SchedulePlan {
  return {
    ...plan,
    people: plan.people.map((p) => {
      if (p.userId !== userId) return p;
      const weeks = p.weeks.map((w, i) => {
        if (i !== week) return w;
        if (day === 4) return { ...w, sat: !w.sat };
        return { ...w, pm: w.pm === day ? null : (day as PmDay) };
      });
      return { ...p, weeks };
    }),
  };
}

/** Các ô khác bản đã lưu (khóa `cellId`). Dời OFF chiều sang ngày khác là hai ô. */
export function editedCells(saved: SchedulePlan, edited: SchedulePlan): Set<string> {
  const old = new Map(saved.people.map((p) => [p.userId, p.weeks]));
  const cells = new Set<string>();
  for (const p of edited.people)
    p.weeks.forEach((w, i) => {
      const was = old.get(p.userId)?.[i];
      if (!was) return;
      if (was.pm !== w.pm)
        for (const d of [was.pm, w.pm]) if (d !== null) cells.add(cellId(p.userId, i, d));
      if (was.sat !== w.sat) cells.add(cellId(p.userId, i, 4));
    });
  return cells;
}
