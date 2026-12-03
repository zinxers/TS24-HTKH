// Đầu vào dựng lịch đọc từ DB: người đang hoạt động và ngày lễ của tháng.
import {
  addDays,
  scheduleWeeks,
  type Holiday,
  type IsoDate,
  type ScheduleMember,
  type ScheduleRole,
  type YearMonth,
} from '@ts24-htkh/shared';
import type { HolidayStore, TeamStore, UserStore } from '../../unit-of-work';

/** Người đang hoạt động; Trưởng phòng không thuộc team nào trong lịch. */
export async function scheduleMembers(
  userStore: Pick<UserStore, 'listActive'>,
  teamStore: TeamStore,
): Promise<ScheduleMember[]> {
  const [users, teams] = await Promise.all([userStore.listActive({}), teamStore.list()]);
  const order = new Map(teams.map((t) => [t.id, t.sort_order]));
  return users
    .filter((u) => u.status === 'active')
    .map((u) => {
      const head = u.role === 'head';
      return {
        userId: u.id,
        name: u.full_name,
        role: u.role as ScheduleRole,
        teamId: head ? null : u.team_id,
        teamName: head ? null : u.team_name,
        teamOrder: head || !u.team_id ? 0 : (order.get(u.team_id) ?? 0),
      };
    });
}

/** Ngày lễ từ thứ Hai tuần đầu đến thứ Bảy tuần cuối của tháng. */
export function monthHolidays(store: HolidayStore, month: YearMonth): Promise<Holiday[]> {
  const weeks = scheduleWeeks(month);
  return store.between(addDays(weeks[0]!, -4), addDays(weeks.at(-1)!, 1));
}

export const monthHolidayDays = async (store: HolidayStore, month: YearMonth): Promise<IsoDate[]> =>
  (await monthHolidays(store, month)).map((h) => h.day);
