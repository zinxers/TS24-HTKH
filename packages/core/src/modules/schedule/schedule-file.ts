import type { TeamRow } from '@ts24-htkh/db';
import { addDays, type Holiday, type SchedulePlan } from '@ts24-htkh/shared';
import type { ScheduleWorkbookData } from '@ts24-htkh/xlsx-report';

/**
 * Dữ liệu file Excel: tên team ngắn như trang /team. `prev`: lịch tháng trước để hiện cột T7 tháng trước
 * (service chọn bản). Ngày dự kiến là T6 cho người trực T7 (luật OFF chiều mới): ô khác T6 tính là đổi ngày.
 */
export function scheduleFileData(
  plan: SchedulePlan,
  prev: SchedulePlan | null,
  teams: TeamRow[],
  holidays: Holiday[],
): ScheduleWorkbookData {
  const short = new Map(teams.map((t) => [t.id, t.short_name ?? t.name]));
  const shown: SchedulePlan = {
    ...plan,
    people: plan.people.map((p) => ({
      ...p,
      teamName: p.teamId ? (short.get(p.teamId) ?? p.teamName) : null,
    })),
  };
  const lastFri = prev?.weeks.at(-1);
  const sat = lastFri ? addDays(lastFri, 1) : null;
  return {
    plan: shown,
    prevLastSat: Object.fromEntries(
      (prev?.people ?? []).flatMap((p) => {
        const w = p.weeks.at(-1);
        return w ? [[p.userId, w.sat]] : [];
      }),
    ),
    prevLastSatLabel: sat
      ? `T7 T${Number(sat.slice(5, 7))} (${sat.slice(8, 10)}/${sat.slice(5, 7)})`
      : null,
    planned: plan.people.map((p) => p.weeks.map((w) => (w.sat ? 3 : null))),
    holidays,
  };
}
