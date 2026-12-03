// Theo dõi báo cáo theo team (spec Mốc 10b mục 8): đọc DB rồi gọi hàm thuần `reportFollowUp`.
import {
  addDays,
  daysBetween,
  dayOfWeek,
  reportFollowUp,
  scheduleMonthOf,
  scheduleSatOff,
  toVnDate,
  type FollowUp,
  type IsoDate,
  type KpiRange,
  type SchedulePlan,
} from '@ts24-htkh/shared';
import type { HolidayStore, KpiTeamStore, UserStore, WorkScheduleStore } from '../../unit-of-work';

export interface FollowUpDeps {
  users: Pick<UserStore, 'listActive'>;
  kpiTeam: Pick<KpiTeamStore, 'reportDates'>;
  holidays: HolidayStore;
  schedules: Pick<WorkScheduleStore, 'find'>;
}

export async function teamFollowUp(
  deps: FollowUpDeps,
  teamId: string,
  range: KpiRange,
  today: IsoDate,
): Promise<FollowUp> {
  const to = range.to < today ? range.to : today;
  const users = (await deps.users.listActive({ teamId })).filter((u) => u.status === 'active');
  const sats: IsoDate[] = [];
  for (let i = 0; i <= daysBetween(range.from, to); i++) {
    const d = addDays(range.from, i);
    if (dayOfWeek(d) === 6) sats.push(d);
  }
  const months = [...new Set(sats.map(scheduleMonthOf))];
  const [reports, holidays, rows] = await Promise.all([
    deps.kpiTeam.reportDates(
      users.map((u) => u.id),
      range,
    ),
    deps.holidays.between(range.from, range.to),
    Promise.all(months.map((m) => deps.schedules.find(m))),
  ]);
  const published = rows.flatMap((r) => (r?.published ? [r.published] : [])) as SchedulePlan[];
  const covered = new Set(published.map((p) => p.month));
  // T7 của tuần chưa có bản công bố: không tính là ngày làm việc của ai.
  const noPlan = sats.filter((d) => !covered.has(scheduleMonthOf(d)));
  const days = new Map(reports.map((r) => [r.userId, r.days]));
  return reportFollowUp(
    users.map((u) => ({
      userId: u.id,
      name: u.full_name,
      days: days.get(u.id) ?? [],
      // shortcut: người chuyển team tính cả kỳ ở team mới vì không lưu ngày chuyển, nâng cấp khi có lịch sử team
      since: toVnDate(new Date(u.created_at)),
    })),
    range.from,
    range.to,
    today,
    [...holidays.map((h) => h.day), ...noPlan],
    scheduleSatOff(published),
  );
}
