// Dòng "Tuần này" (spec Mốc 10b mục 9), chuyển từ hệ thống cũ `scheduleMyWeek`.
import { type IsoDate, addDays, dayOfWeek } from '../date';
import type { Holiday } from '../holiday';
import { scheduleDay, type PmDay, type SchedulePlan } from './plan';

const ddmm = (d: IsoDate): string => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const DAYS: PmDay[] = [0, 1, 2, 3];

/** Thứ Sáu của tuần (thứ Hai → thứ Bảy) chứa `today`; Chủ nhật lấy tuần kế tiếp. */
export const myWeekFriday = (today: IsoDate): IsoDate => {
  const dow = dayOfWeek(today);
  return addDays(today, dow === 0 ? 5 : 5 - dow);
};

/** Câu lịch tuần của một người, không có tiền tố "Tuần này:". null khi không có lịch hoặc người đó không có trong lịch. */
export function myWeekLine(
  plan: SchedulePlan | null,
  userId: string,
  today: IsoDate,
  holidays: Holiday[],
): string | null {
  if (!plan) return null;
  const friday = myWeekFriday(today);
  const k = plan.weeks.indexOf(friday);
  const me = plan.people.find((p) => p.userId === userId);
  const week = k < 0 ? undefined : me?.weeks[k];
  if (!week) return null;
  const hol = new Map(holidays.map((h) => [h.day, h.name]));
  const parts: string[] = [];
  const pmDay = week.pm === null ? null : scheduleDay(friday, week.pm);
  if (week.pm !== null && pmDay && !hol.has(pmDay))
    parts.push(`nghỉ chiều T${week.pm + 3} ${ddmm(pmDay)}`);
  for (const d of DAYS) {
    const day = scheduleDay(friday, d);
    if (hol.has(day)) parts.push(`nghỉ lễ T${d + 3} ${ddmm(day)}`);
  }
  if (!parts.length && !week.sat) parts.push('làm cả tuần');
  const sat = scheduleDay(friday, 4);
  const satHol = hol.get(sat);
  const note = satHol === undefined ? '' : `trùng lễ ${satHol}`;
  parts.push(
    week.sat
      ? `làm sáng T7 ${ddmm(sat)} (08:00 – 12:00${note ? `, ${note}` : ''})`
      : `nghỉ T7 ${ddmm(sat)}${note ? ` (${note})` : ''}`,
  );
  return parts.join(', ');
}
