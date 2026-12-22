// Theo dõi báo cáo (spec Mốc 10b mục 8), chuyển từ hệ thống cũ `Pure.js` `reportFollowUp`, `workdaysBetween`.
import { type IsoDate, addDays, dayOfWeek, daysBetween } from '../date';
import { scheduleDay, type SchedulePlan } from './plan';

/** Ngày làm việc từ `from` đến `to` (tính cả hai đầu): bỏ Chủ nhật và ngày lễ. */
export function workdaysBetween(from: IsoDate, to: IsoDate, holidays: IsoDate[]): IsoDate[] {
  const hol = new Set(holidays);
  const out: IsoDate[] = [];
  for (let i = 0; i <= daysBetween(from, to); i++) {
    const day = addDays(from, i);
    if (dayOfWeek(day) !== 0 && !hol.has(day)) out.push(day);
  }
  return out;
}

/** `userId` → các T7 nghỉ theo lịch (`sat = false`). */
export function scheduleSatOff(plans: SchedulePlan[]): Record<string, IsoDate[]> {
  const out: Record<string, IsoDate[]> = {};
  for (const plan of plans)
    plan.weeks.forEach((friday, w) => {
      for (const p of plan.people)
        if (!p.weeks[w]?.sat) (out[p.userId] ??= []).push(scheduleDay(friday, 4));
    });
  return out;
}

/** Một người đang hoạt động trong team. `days`: các ngày (giờ VN) có gửi báo cáo; `since`: ngày tạo tài khoản. */
export interface FollowUpRow {
  userId: string;
  name: string;
  days: IsoDate[];
  since: IsoDate;
}

export interface FollowUpPerson {
  userId: string;
  name: string;
  reported: number;
  workdays: number;
  missing: number;
  /** 8 ngày làm việc gần nhất của team: true đã gửi, false chưa gửi, null không phải ngày làm của người đó. */
  last8: (boolean | null)[];
}

export interface FollowUp {
  workdays: number;
  /** null khi hôm nay không phải ngày làm việc của ai. */
  todayMissing: { userId: string; name: string }[] | null;
  /** Ngày của từng chấm trong `last8`, cùng thứ tự. */
  last8Days: IsoDate[];
  people: FollowUpPerson[];
}

/** Ai chưa gửi báo cáo trong các ngày làm việc từ `from` đến min(`to`, `today`).
 * Ngày nghỉ theo lịch (`off`) hoặc trước `since` chỉ tính khi người đó có gửi. */
export function reportFollowUp(
  rows: FollowUpRow[],
  from: IsoDate,
  to: IsoDate,
  today: IsoDate,
  holidays: IsoDate[],
  off: Record<string, IsoDate[]>,
): FollowUp {
  const keys = workdaysBetween(from, to < today ? to : today, holidays);
  const last = keys.slice(-8);
  const todayIsWork =
    dayOfWeek(today) !== 0 && today >= from && today <= to && !holidays.includes(today);
  const todayMissing: { userId: string; name: string }[] = [];
  let todayPeople = 0;
  const people = rows.map((r) => {
    const has = new Set(r.days);
    const myOff = new Set(off[r.userId] ?? []);
    const isOff = (k: IsoDate) => !has.has(k) && (k < r.since || myOff.has(k));
    const mine = keys.filter((k) => !isOff(k));
    const reported = mine.filter((k) => has.has(k)).length;
    if (todayIsWork && !isOff(today)) {
      todayPeople++;
      if (!has.has(today)) todayMissing.push({ userId: r.userId, name: r.name });
    }
    return {
      userId: r.userId,
      name: r.name,
      reported,
      workdays: mine.length,
      missing: mine.length - reported,
      last8: last.map((k) => (isOff(k) ? null : has.has(k))),
    };
  });
  people.sort((a, b) => b.missing - a.missing || a.name.localeCompare(b.name, 'vi'));
  // Không ai làm hôm nay (cả team nghỉ theo lịch): như ngày nghỉ, không hiện dòng hôm nay.
  return {
    workdays: keys.length,
    todayMissing: todayPeople ? todayMissing : null,
    last8Days: last,
    people,
  };
}
