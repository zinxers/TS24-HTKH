import type { TeamRow } from '@ts24-htkh/db';
import { addDays, plannedPm, type Holiday, type SchedulePlan } from '@ts24-htkh/shared';
import type { ScheduleWorkbookData } from '@ts24-htkh/xlsx-report';

/**
 * Dữ liệu file Excel: tên team ngắn như trang /team. `prev`: lịch tháng trước để hiện cột T7 tháng trước
 * (service chọn bản); `prevDraft`: nháp tháng trước, nguồn thuật toán đã dùng để tính ngày dự kiến.
 */
export function scheduleFileData(
  plan: SchedulePlan,
  prev: SchedulePlan | null,
  prevDraft: SchedulePlan | null,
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
    planned: plannedPm(plan, prevDraft),
    holidays,
  };
}
