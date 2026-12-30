// Thuật toán tạo lịch làm việc tháng (spec Mốc 10a mục 6). Hàm thuần, không dùng `Date`.
import type { IsoDate } from '../date';
import { scheduleWeeks, type YearMonth } from '../schedule-weeks';
import { fillPm, placePm } from './pm-assign';
import {
  isManager,
  type ScheduleRole,
  type SchedulePerson,
  type SchedulePlan,
  type ScheduleWeek,
} from './plan';

export interface ScheduleMember {
  userId: string;
  name: string;
  role: ScheduleRole;
  teamId: string | null;
  teamName: string | null;
  /** `sort_order` của team; Trưởng phòng = 0. */
  teamOrder: number;
}

const byName = (a: { name: string }, b: { name: string }): number =>
  a.name.localeCompare(b.name, 'vi');
const roleRank = (r: ScheduleRole): number => (r === 'head' ? 0 : r === 'manager' ? 1 : 2);

/** Trưởng phòng; rồi từng team: Quản lý, Nhân viên: giữ thứ tự tháng trước, người mới cuối theo tên. */
export function orderMembers(
  members: ScheduleMember[],
  prev: SchedulePlan | null,
): ScheduleMember[] {
  const prevIdx = new Map(prev?.people.map((p, i) => [p.userId, i]));
  return [...members].sort((a, b) => {
    if ((a.role === 'head') !== (b.role === 'head')) return a.role === 'head' ? -1 : 1;
    if (a.teamOrder !== b.teamOrder) return a.teamOrder - b.teamOrder;
    if (a.role !== b.role) return roleRank(a.role) - roleRank(b.role);
    const ia = prevIdx.get(a.userId) ?? Infinity;
    const ib = prevIdx.get(b.userId) ?? Infinity;
    if (ia !== ib) return ia - ib;
    return byName(a, b) || a.userId.localeCompare(b.userId);
  });
}

const satSeries = (first: boolean, n: number): boolean[] =>
  Array.from({ length: n }, (_, w) => (w % 2 === 0 ? first : !first));

/** Người mới: làm T7 tuần 1 nếu phía đó trong team ít người hơn; hòa thì xét cả phòng; vẫn hòa thì nghỉ. */
function newSat(known: { teamId: string | null; sat0: boolean }[], teamId: string | null): boolean {
  const side = (list: typeof known): number => list.filter((x) => x.sat0).length * 2 - list.length;
  const team = side(known.filter((x) => x.teamId === teamId));
  if (team !== 0) return team < 0;
  return side(known) < 0;
}

/** Phía T7 tuần 1 của từng người theo thứ tự dòng. */
function firstSats(ordered: ScheduleMember[], prev: SchedulePlan | null): boolean[] {
  const prevById = new Map(prev?.people.map((p) => [p.userId, p]));
  const out = ordered.map((m): boolean | null => {
    const last = prevById.get(m.userId)?.weeks.at(-1);
    return last ? !last.sat : null;
  });
  if (!prev) {
    ordered.filter(isManager).forEach((m, i) => (out[ordered.indexOf(m)] = i % 2 === 0));
    const staffSeen = new Map<string | null, number>();
    ordered.forEach((m, i) => {
      if (isManager(m)) return;
      const j = staffSeen.get(m.teamId) ?? 0;
      staffSeen.set(m.teamId, j + 1);
      out[i] = j % 2 === 0;
    });
  }
  const known = (): { teamId: string | null; sat0: boolean }[] =>
    ordered.flatMap((m, i) => (out[i] === null ? [] : [{ teamId: m.teamId, sat0: out[i]! }]));
  ordered.forEach((m, i) => {
    if (out[i] === null) out[i] = newSat(known(), m.teamId);
  });
  return out as boolean[];
}

export function buildSchedulePlan(
  month: YearMonth,
  members: ScheduleMember[],
  prev: SchedulePlan | null,
  holidays: IsoDate[] = [],
): SchedulePlan {
  const hol = new Set(holidays);
  const weeks = scheduleWeeks(month);
  const ordered = orderMembers(members, prev);
  const sats = firstSats(ordered, prev);
  const people: SchedulePerson[] = ordered.map((m, i) => ({
    userId: m.userId,
    name: m.name,
    role: m.role,
    teamId: m.teamId,
    teamName: m.teamName,
    weeks: satSeries(sats[i]!, weeks.length).map((sat) => ({ sat, pm: null })),
  }));
  const plan: SchedulePlan = { month, weeks, people };
  fillPm(people, weeks, 0, prev, hol);
  return plan;
}

/** Giữ tuần 1, xếp lại tuần 2 trở đi theo luật, nối tiếp từ tuần 1 (và tháng trước nếu có). */
export function recalcFromFirstWeek(
  plan: SchedulePlan,
  holidays: IsoDate[] = [],
  prev: SchedulePlan | null = null,
): SchedulePlan {
  const n = plan.weeks.length;
  if (n <= 1) return structuredClone(plan);
  const people: SchedulePerson[] = plan.people.map((p) => ({
    ...p,
    weeks: satSeries(p.weeks[0]!.sat, n).map((sat, w) =>
      w === 0 ? { ...p.weeks[0]! } : { sat, pm: null },
    ),
  }));
  fillPm(people, plan.weeks, 1, prev, new Set(holidays));
  return { ...plan, weeks: [...plan.weeks], people };
}

/** Xếp lịch cho một người mới vào lịch đã có, không đụng ô người khác. */
export function placeNewPerson(
  plan: SchedulePlan,
  member: ScheduleMember,
  holidays: IsoDate[] = [],
): ScheduleWeek[] {
  const known = plan.people.map((p) => ({ teamId: p.teamId, sat0: p.weeks[0]?.sat ?? false }));
  const sats = satSeries(newSat(known, member.teamId), plan.weeks.length);
  const person: SchedulePerson = { ...member, weeks: sats.map((sat) => ({ sat, pm: null })) };
  placePm(plan.people, plan.weeks, person, new Set(holidays));
  return person.weeks;
}
