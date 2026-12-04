// Thuật toán tạo lịch làm việc tháng (spec Mốc 10a mục 6). Hàm thuần, không dùng `Date`.
import type { IsoDate } from '../date';
import { scheduleWeeks, type YearMonth } from '../schedule-weeks';
import { isPeak } from './peak';
import {
  isManager,
  scheduleDay,
  type PmDay,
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

const DAYS: PmDay[] = [0, 1, 2, 3];
const byName = (a: { name: string }, b: { name: string }): number =>
  a.name.localeCompare(b.name, 'vi');
const roleRank = (r: ScheduleRole): number => (r === 'head' ? 0 : r === 'manager' ? 1 : 2);

/** Trưởng phòng; rồi từng team: Quản lý (theo tên), Nhân viên (giữ thứ tự tháng trước, người mới cuối theo tên). */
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
    if (a.role === 'staff' && ia !== ib) return ia - ib;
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

/** Chỉ số team theo thứ tự xuất hiện trong lịch (team đầu = 1); không team (Trưởng phòng) = 0. */
function teamIndexes(people: { teamId: string | null }[]): Map<string | null, number> {
  const out = new Map<string | null, number>([[null, 0]]);
  for (const p of people) if (!out.has(p.teamId)) out.set(p.teamId, out.size);
  return out;
}

/** Ngày OFF của tuần làm T7 cuối để xoay tiếp. Theo ngày thực tế (kể cả sửa tay), trừ tuần mà
 * ngày xoay tới trùng cao điểm: khi đó lấy ngày xoay tới (kể cả ô đã sửa tay), để ô bị đẩy không kéo
 * cả nhóm về một ngày. Chưa xét ngày lễ tháng trước (hàm không nhận danh sách lễ). */
function lastRotation(weeks: ScheduleWeek[], fridays: IsoDate[]): PmDay | null {
  let e: PmDay | null = null;
  weeks.forEach((w, j) => {
    if (!w.sat) return;
    const next = e === null ? null : (((e + 1) % 4) as PmDay);
    if (next !== null && (w.pm === null || isPeak(scheduleDay(fridays[j]!, next)))) e = next;
    else if (w.pm !== null) e = w.pm;
  });
  return e;
}

/** Ngày OFF chiều dự kiến trước bước xử lý cao điểm, `[người][tuần]`. */
export function plannedPm(plan: SchedulePlan, prev: SchedulePlan | null): (PmDay | null)[][] {
  const prevById = new Map(prev?.people.map((p) => [p.userId, p]));
  const teamIdx = teamIndexes(plan.people);
  const groupRank = new Map<string, number>();
  return plan.people.map((p) => {
    const pw = prevById.get(p.userId)?.weeks;
    const last = pw && lastRotation(pw, prev!.weeks);
    let start: number;
    if (last != null) start = last + 1;
    else {
      const key = `${p.teamId}|${isManager(p)}|${p.weeks[0]?.sat ?? false}`;
      const r = groupRank.get(key) ?? 0;
      groupRank.set(key, r + 1);
      start = r + teamIdx.get(p.teamId)!;
    }
    let k = 0;
    return p.weeks.map((w) => (w.sat ? (((start + k++) % 4) as PmDay) : null));
  });
}

/** Chọn ngày OFF chiều thực tế: giữ ngày dự kiến nếu hợp lệ, không thì ngày hợp lệ ít người nhất.
 * Không bao giờ chọn ngày lễ; không còn ngày nào thì trả `null`. */
function pickDay(
  friday: IsoDate,
  expected: PmDay,
  manager: boolean,
  off: number[],
  mgrOff: number[],
  holidays: ReadonlySet<IsoDate>,
): PmDay | null {
  const free = DAYS.filter((d) => !holidays.has(scheduleDay(friday, d)));
  const ok = (d: PmDay, allowPeak: boolean): boolean =>
    (allowPeak || !isPeak(scheduleDay(friday, d))) && (!manager || mgrOff[d]! < 2);
  if (free.includes(expected) && ok(expected, false)) return expected;
  const best = (cands: PmDay[]): PmDay | undefined =>
    cands.sort(
      (a, b) => off[a]! - off[b]! || ((a - expected + 4) % 4) - ((b - expected + 4) % 4),
    )[0];
  return (
    best(free.filter((d) => ok(d, false))) ??
    best(free.filter((d) => ok(d, true))) ??
    best([...free]) ??
    null
  );
}

function offCounts(people: SchedulePerson[], w: number): { off: number[]; mgrOff: number[] } {
  const off = [0, 0, 0, 0];
  const mgrOff = [0, 0, 0, 0];
  for (const p of people) {
    const pm = p.weeks[w]?.pm;
    if (pm == null) continue;
    off[pm]!++;
    if (isManager(p)) mgrOff[pm]!++;
  }
  return { off, mgrOff };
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
  assignPm(people, weeks, plannedPm(plan, prev), hol);
  return plan;
}

/** Gán OFF chiều thực tế cho từng tuần, lần lượt theo thứ tự dòng (đếm cả người đã xếp trong tuần). */
function assignPm(
  people: SchedulePerson[],
  weeks: IsoDate[],
  expected: (PmDay | null)[][],
  hol: ReadonlySet<IsoDate>,
): void {
  weeks.forEach((friday, w) => {
    const { off, mgrOff } = offCounts([], w);
    people.forEach((p, i) => {
      const e = expected[i]![w];
      if (e == null) return;
      const d = pickDay(friday, e, isManager(p), off, mgrOff, hol);
      if (d === null) return;
      p.weeks[w]!.pm = d;
      off[d]!++;
      if (isManager(p)) mgrOff[d]!++;
    });
  });
}

/** Giữ tuần 1, xếp lại tuần 2 trở đi theo luật, nối tiếp từ tuần 1 (và tháng trước nếu có).
 * Ô OFF tuần 1 mà ngày dự kiến bị chặn (cao điểm, lễ) thì xoay tiếp từ ngày dự kiến,
 * để các tuần sau không dồn về ngày bị đẩy tới. */
export function recalcFromFirstWeek(
  plan: SchedulePlan,
  holidays: IsoDate[] = [],
  prev: SchedulePlan | null = null,
): SchedulePlan {
  const n = plan.weeks.length;
  if (n <= 1) return structuredClone(plan);
  const hol = new Set(holidays);
  const friday0 = plan.weeks[0]!;
  const sats = plan.people.map((p) => satSeries(p.weeks[0]!.sat, n));
  const planned = plannedPm(
    { ...plan, people: plan.people.map((p, i) => ({ ...p, weeks: sats[i]!.map((sat) => ({ sat, pm: null })) })) },
    prev,
  );
  const blocked = (d: PmDay): boolean =>
    isPeak(scheduleDay(friday0, d)) || hol.has(scheduleDay(friday0, d));
  const prevById = new Map(prev?.people.map((p) => [p.userId, p]));
  const prevWeeks = prev?.weeks ?? [];
  // Tuần tháng trước + tuần 1, thẳng hàng với `weeks` để plannedPm biết ngày của từng tuần.
  const head: SchedulePlan = {
    ...plan,
    weeks: [...prevWeeks, friday0],
    people: plan.people.map((p, i) => {
      const w1 = p.weeks[0]!;
      const want = planned[i]![0];
      const pm = w1.sat && w1.pm !== null && want != null && blocked(want) ? want : w1.pm;
      const before = prevById.get(p.userId)?.weeks ?? prevWeeks.map(() => ({ sat: false, pm: null }));
      return { ...p, weeks: [...before, { sat: w1.sat, pm }] };
    }),
  };
  const tail: SchedulePlan = {
    ...plan,
    weeks: plan.weeks.slice(1),
    people: plan.people.map((p, i) => ({
      ...p,
      weeks: sats[i]!.slice(1).map((sat) => ({ sat, pm: null })),
    })),
  };
  assignPm(tail.people, tail.weeks, plannedPm(tail, head), hol);
  return {
    ...plan,
    weeks: [...plan.weeks],
    people: plan.people.map((p, i) => ({
      ...p,
      weeks: [{ ...p.weeks[0]! }, ...tail.people[i]!.weeks],
    })),
  };
}

/** Xếp lịch cho một người mới vào lịch đã có, không đụng ô người khác. */
export function placeNewPerson(
  plan: SchedulePlan,
  member: ScheduleMember,
  holidays: IsoDate[] = [],
): ScheduleWeek[] {
  const hol = new Set(holidays);
  const known = plan.people.map((p) => ({ teamId: p.teamId, sat0: p.weeks[0]?.sat ?? false }));
  const sats = satSeries(newSat(known, member.teamId), plan.weeks.length);
  const person: SchedulePerson = { ...member, weeks: sats.map((sat) => ({ sat, pm: null })) };
  const lastOfTeam = plan.people.findLastIndex((p) => p.teamId === member.teamId);
  const at = lastOfTeam < 0 ? plan.people.length : lastOfTeam + 1;
  const people = [...plan.people.slice(0, at), person, ...plan.people.slice(at)];
  const expected = plannedPm({ ...plan, people }, null)[at]!;
  return plan.weeks.map((friday, w) => {
    const e = expected[w];
    if (e == null) return { sat: false, pm: null };
    const { off, mgrOff } = offCounts(plan.people, w);
    return { sat: true, pm: pickDay(friday, e, isManager(member), off, mgrOff, hol) };
  });
}
