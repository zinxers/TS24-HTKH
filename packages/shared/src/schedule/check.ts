// Bộ kiểm luật lịch làm việc (spec Mốc 10a mục 7). Chỉ cảnh báo, không chặn lưu hay công bố.
import { type IsoDate, addDays } from '../date';
import type { Holiday } from '../holiday';
import { isPeak } from './peak';
import { isManager, scheduleDay, type PmDay, type ScheduleDay, type SchedulePlan } from './plan';

export type ScheduleWarningKind = 'sat-managers' | 'pm-managers' | 'hours' | 'peak' | 'holiday';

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

/** Cảnh báo sắp theo tuần, rồi theo loại: sat-managers, pm-managers, hours, peak, holiday.
 * Tuần có ngày lễ (T2–T7) không cảnh báo lệch 40h (spec Mốc 10b mục 7). */
export function checkSchedulePlan(plan: SchedulePlan, holidays: Holiday[] = []): ScheduleWarning[] {
  const out: ScheduleWarning[] = [];
  const hol = new Map(holidays.map((h) => [h.day, h.name]));
  plan.weeks.forEach((friday, week) => {
    const holidayWeek = [-4, -3, -2, -1, 0, 1].some((n) => hol.has(addDays(friday, n)));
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
      if (holidayWeek) break;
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
      if (pm === null || hol.has(scheduleDay(friday, pm)) || !isPeak(scheduleDay(friday, pm)))
        continue;
      out.push({
        kind: 'peak',
        week,
        day: pm,
        userId: p.userId,
        message: `${p.name} OFF chiều ${dayName(pm)} ${ddmm(scheduleDay(friday, pm))} (cao điểm)`,
      });
    }
    const satDay = scheduleDay(friday, 4);
    const satName = hol.get(satDay);
    if (satName !== undefined)
      out.push({
        kind: 'holiday',
        week,
        day: 4,
        message: `T7 ${ddmm(satDay)} trùng lễ ${satName}: ${plan.people.filter((p) => at(p).sat).length} người được phân trực`,
      });
    for (const p of plan.people) {
      const pm = at(p).pm;
      if (pm === null || !hol.has(scheduleDay(friday, pm))) continue;
      out.push({
        kind: 'holiday',
        week,
        day: pm,
        userId: p.userId,
        message: `${p.name} OFF chiều ${dayName(pm)} ${ddmm(scheduleDay(friday, pm))} (ngày lễ)`,
      });
    }
  });
  return out;
}
