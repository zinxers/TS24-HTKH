// Xếp OFF chiều (spec docs/superpowers/specs/2026-12-04-off-chieu-chia-deu-design.md, mục Thuật toán).
// Hàm thuần, không dùng `Date`. Không export ở index.ts.
import type { IsoDate } from '../date';
import { isPeak } from './peak';
import { isManager, scheduleDay, type PmDay, type SchedulePerson, type SchedulePlan } from './plan';

const MID: PmDay[] = [0, 1, 2];
const isMid = (pm: PmDay | null | undefined): pm is PmDay => pm != null && pm !== 3;

/** Tuần đặc biệt: T6 là cao điểm hoặc ngày lễ. */
export const isSpecial = (friday: IsoDate, hol: ReadonlySet<IsoDate>): boolean => {
  const t6 = scheduleDay(friday, 3);
  return isPeak(t6) || hol.has(t6);
};

/** Ngày T3–T5 được xếp: không lễ, không cao điểm; hết thì chấp nhận cao điểm. */
export function allowedDays(friday: IsoDate, hol: ReadonlySet<IsoDate>): PmDay[] {
  const free = MID.filter((d) => !hol.has(scheduleDay(friday, d)));
  const calm = free.filter((d) => !isPeak(scheduleDay(friday, d)));
  return calm.length ? calm : free;
}

/** Mặc định khi chưa có lần OFF T3–T5 nào: `(hạng trong nhóm + chỉ số team) % 3`. */
function defaultDays(people: SchedulePerson[]): PmDay[] {
  const teamIdx = new Map<string | null, number>([[null, 0]]);
  for (const p of people) if (!teamIdx.has(p.teamId)) teamIdx.set(p.teamId, teamIdx.size);
  const rank = new Map<string, number>();
  return people.map((p) => {
    const key = `${p.teamId}|${isManager(p)}|${p.weeks[0]?.sat ?? false}`;
    const r = rank.get(key) ?? 0;
    rank.set(key, r + 1);
    return ((r + teamIdx.get(p.teamId)!) % 3) as PmDay;
  });
}

/** Hạn mức mỗi ngày trong `D`: `⌊n/k⌋`, phần dư cho ngày nhiều người muốn hơn (hòa thì T3 → T5). */
function quota(wanted: PmDay[], D: PmDay[]): number[] {
  const q = [0, 0, 0];
  const want = [0, 0, 0];
  for (const d of wanted) want[d]!++;
  for (const d of D) q[d] = Math.floor(wanted.length / D.length);
  [...D]
    .sort((a, b) => want[b]! - want[a]! || a - b)
    .slice(0, wanted.length % D.length)
    .forEach((d) => q[d]!++);
  return q;
}

/**
 * Gán `pm` cho mọi tuần `w >= from`; tuần trước `from` giữ nguyên và là lịch sử xoay.
 * Bộ đếm xoay: ô `pm ∈ {0,1,2}` gần nhất trong tháng này, rồi nháp tháng trước (theo `userId`).
 */
export function fillPm(
  people: SchedulePerson[],
  weeks: IsoDate[],
  from: number,
  prev: SchedulePlan | null,
  holidays: ReadonlySet<IsoDate>,
): void {
  const prevById = new Map(prev?.people.map((p) => [p.userId, p.weeks]));
  const fallback = defaultDays(people);
  const lastMid = (i: number, w: number): PmDay | null => {
    const p = people[i]!;
    for (let j = w - 1; j >= 0; j--) if (isMid(p.weeks[j]?.pm)) return p.weeks[j]!.pm;
    const pw = prevById.get(p.userId) ?? [];
    for (let j = pw.length - 1; j >= 0; j--) if (isMid(pw[j]!.pm)) return pw[j]!.pm;
    return null;
  };

  for (let w = from; w < weeks.length; w++) {
    const friday = weeks[w]!;
    const special = isSpecial(friday, holidays);
    for (const p of people) p.weeks[w]!.pm = p.weeks[w]!.sat && !special ? 3 : null;
    const D = special ? allowedDays(friday, holidays) : [];
    if (!D.length) continue;

    const sat = people.flatMap((p, i) => (p.weeks[w]!.sat ? [i] : []));
    const wanted = new Map<number, PmDay>();
    for (const i of sat) {
      const last = lastMid(i, w);
      wanted.set(i, last === null ? fallback[i]! : (((last + 1) % 3) as PmDay));
    }
    const left = new Map<string | null, number[]>();
    for (const team of new Set(sat.map((i) => people[i]!.teamId))) {
      const mine = sat.filter((i) => people[i]!.teamId === team);
      left.set(team, quota(mine.map((i) => wanted.get(i)!), D));
    }
    const mgrOff = [0, 0, 0];
    for (const i of sat) {
      const p = people[i]!;
      const q = left.get(p.teamId)!;
      const tries = [0, 1, 2].map((k) => ((wanted.get(i)! + k) % 3) as PmDay);
      const fits = (d: PmDay, strict: boolean): boolean =>
        D.includes(d) && q[d]! > 0 && (!strict || !isManager(p) || mgrOff[d]! < 2);
      // Tổng hạn mức của team bằng số người nên luôn còn ngày khớp ở lần duyệt không xét Quản lý.
      const d = tries.find((t) => fits(t, true)) ?? tries.find((t) => fits(t, false))!;
      p.weeks[w]!.pm = d;
      q[d]!--;
      if (isManager(p)) mgrOff[d]!++;
    }
  }
}

/**
 * OFF chiều của một người mới chèn vào lịch có sẵn (Cập nhật nhân sự), không đụng ô người khác.
 * Tuần thường: T6. Tuần đặc biệt: ngày trong `D` ít người cùng team OFF nhất, hòa thì ngày xoay tới,
 * giữ tối đa 2 Quản lý mỗi chiều nếu được.
 */
export function placePm(
  others: SchedulePerson[],
  weeks: IsoDate[],
  person: SchedulePerson,
  holidays: ReadonlySet<IsoDate>,
): void {
  const team = others.filter((p) => p.teamId === person.teamId);
  const managers = others.filter(isManager);
  let last: PmDay | null = null;
  weeks.forEach((friday, w) => {
    const cell = person.weeks[w]!;
    const special = isSpecial(friday, holidays);
    cell.pm = cell.sat && !special ? 3 : null;
    const D = cell.sat && special ? allowedDays(friday, holidays) : [];
    if (!D.length) return;
    const count = (list: SchedulePerson[], d: PmDay): number =>
      list.filter((p) => p.weeks[w]!.pm === d).length;
    const start = last === null ? 0 : (last + 1) % 3;
    const tries = [0, 1, 2].map((k) => ((start + k) % 3) as PmDay).filter((d) => D.includes(d));
    const ok = tries.filter((d) => !isManager(person) || count(managers, d) < 2);
    const pool = ok.length ? ok : tries;
    const d = pool.reduce((a, b) => (count(team, b) < count(team, a) ? b : a));
    cell.pm = d;
    last = d;
  });
}
