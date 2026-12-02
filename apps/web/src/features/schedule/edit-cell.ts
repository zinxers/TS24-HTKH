import type { PmDay, ScheduleDay, SchedulePlan } from '@ts24-htkh/shared';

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
