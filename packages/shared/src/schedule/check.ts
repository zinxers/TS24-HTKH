// Bộ kiểm luật lịch làm việc (spec Mốc 10a mục 7). Chỉ cảnh báo, không chặn lưu hay công bố.
import type { IsoDate } from '../date';
import { isPeak } from './peak';
import { isManager, scheduleDay, type PmDay, type ScheduleDay, type SchedulePlan } from './plan';

export type ScheduleWarningKind = 'sat-managers' | 'pm-managers' | 'hours' | 'peak';

export interface ScheduleWarning {
  kind: ScheduleWarningKind;
  week: number;
  day?: ScheduleDay;
  userId?: string;
  message: string;
}

const DAYS: PmDay[] = [0, 1, 2, 3];
const dayName = (d: ScheduleDay): string => `T${d + 3}`;
const ddmm = (d: IsoDate): string => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Cảnh báo sắp theo tuần, rồi theo loại: sat-managers, pm-managers, hours, peak. */
export function checkSchedulePlan(plan: SchedulePlan): ScheduleWarning[] {
  const out: ScheduleWarning[] = [];
  plan.weeks.forEach((friday, week) => {
    const at = (p: (typeof plan.people)[number]) => p.weeks[week]!;
    const managers = plan.people.filter(isManager);
    const sat = managers.filter((p) => at(p).sat).length;
    if (sat !== 2)
      out.push({
        kind: 'sat-managers',
        week,
        day: 4,
        message: `T7 ${ddmm(scheduleDay(friday, 4))}: ${sat} Quản lý trực (yêu cầu 2)`,
      });
    for (const day of DAYS) {
      const n = managers.filter((p) => at(p).pm === day).length;
      if (n > 2)
        out.push({
          kind: 'pm-managers',
          week,
          day,
          message: `Chiều ${dayName(day)} ${ddmm(scheduleDay(friday, day))}: ${n} Quản lý nghỉ (tối đa 2)`,
        });
    }
    for (const p of plan.people) {
      if (at(p).sat !== (at(p).pm !== null))
        out.push({
          kind: 'hours',
          week,
          userId: p.userId,
          message: `${p.name} tuần ${week + 1}: lệch 40h`,
        });
    }
    for (const p of plan.people) {
      const pm = at(p).pm;
      if (pm === null || !isPeak(scheduleDay(friday, pm))) continue;
      out.push({
        kind: 'peak',
        week,
        day: pm,
        userId: p.userId,
        message: `${p.name} OFF chiều ${dayName(pm)} ${ddmm(scheduleDay(friday, pm))} (cao điểm)`,
      });
    }
  });
  return out;
}
