import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../date';
import type { YearMonth } from '../schedule-weeks';
import { buildSchedulePlan, recalcFromFirstWeek } from './build';
import { T12 } from './fixtures';
import { syncSchedulePeople } from './sync';
import { isManager, isPeak, scheduleDay, type PmDay, type SchedulePlan } from './index';

const HOL = ['2027-01-01', '2027-02-09', '2027-02-10', '2027-04-30', '2027-09-02'] as IsoDate[];
const HOLSET = new Set<IsoDate>(HOL);
const NONE = new Set<IsoDate>();

const isSpecial = (friday: IsoDate, hol: ReadonlySet<IsoDate>): boolean => {
  const t6 = scheduleDay(friday, 3);
  return isPeak(t6) || hol.has(t6);
};

/** Ngày được xếp `D` của tuần đặc biệt, theo spec. */
function allowed(friday: IsoDate, hol: ReadonlySet<IsoDate>): PmDay[] {
  const free = ([0, 1, 2] as PmDay[]).filter((d) => !hol.has(scheduleDay(friday, d)));
  const calm = free.filter((d) => !isPeak(scheduleDay(friday, d)));
  return calm.length ? calm : free;
}

/** Kiểm luật OFF chiều mới cho các tuần `w >= from`. */
function checkRules(p: SchedulePlan, hol: ReadonlySet<IsoDate>, from = 0): void {
  p.weeks.forEach((friday, w) => {
    if (w < from) return;
    const at = `${p.month} tuần ${friday}`;
    for (const d of [0, 1, 2, 3] as PmDay[])
      expect(
        p.people.filter((x) => isManager(x) && x.weeks[w]!.pm === d).length,
        at,
      ).toBeLessThanOrEqual(2);
    const sat = p.people.filter((x) => x.weeks[w]!.sat);
    for (const x of p.people) if (!x.weeks[w]!.sat) expect(x.weeks[w]!.pm, at).toBeNull();
    if (!isSpecial(friday, hol)) {
      for (const x of sat) expect(x.weeks[w]!.pm, `${at} ${x.name}`).toBe(3);
      return;
    }
    const D = allowed(friday, hol);
    if (!D.length) {
      for (const x of sat) expect(x.weeks[w]!.pm, at).toBeNull();
      return;
    }
    for (const x of sat) expect(D, `${at} ${x.name}`).toContain(x.weeks[w]!.pm);
    const teams = new Map<string | null, number[]>();
    for (const x of sat) {
      const c = teams.get(x.teamId) ?? [0, 0, 0];
      c[x.weeks[w]!.pm!]!++;
      teams.set(x.teamId, c);
    }
    for (const c of teams.values()) {
      const n = c.reduce((a, b) => a + b, 0);
      for (const d of D) {
        expect(c[d], at).toBeGreaterThanOrEqual(Math.floor(n / D.length));
        expect(c[d], at).toBeLessThanOrEqual(Math.ceil(n / D.length));
      }
    }
  });
}

const MONTHS = [
  '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06',
  '2027-07', '2027-08', '2027-09', '2027-10', '2027-11', '2027-12',
] as YearMonth[];
const chain: SchedulePlan[] = [];
for (const m of MONTHS) chain.push(buildSchedulePlan(m, T12, chain.at(-1) ?? null, HOL));
const month = (m: string): SchedulePlan => chain.find((p) => p.month === m)!;
const weekOf = (p: SchedulePlan, friday: string): number => p.weeks.indexOf(friday as IsoDate);

describe('fillPm qua buildSchedulePlan', () => {
  it('chuỗi 12/2026 → 12/2027', () => {
    for (const p of chain) checkRules(p, HOLSET);
    expect(chain.some((p) => p.weeks.some((f) => !isSpecial(f, HOLSET)))).toBe(true);
    expect(chain.some((p) => p.weeks.some((f) => isSpecial(f, HOLSET)))).toBe(true);
  });

  it('thứ Sáu 26/02/2027: chỉ T3, T4, chia đều', () => {
    const p = month('2027-02');
    const w = weekOf(p, '2027-02-26');
    const teams = new Map<string | null, number[]>();
    for (const x of p.people) {
      const pm = x.weeks[w]!.pm;
      if (pm === null) continue;
      expect([0, 1]).toContain(pm);
      const c = teams.get(x.teamId) ?? [0, 0];
      c[pm]!++;
      teams.set(x.teamId, c);
    }
    for (const c of teams.values()) expect(Math.abs(c[0]! - c[1]!)).toBeLessThanOrEqual(1);
  });

  it('thứ Sáu 01/01/2027 (T6 lễ): xoay T3–T5', () => {
    const p = month('2027-01');
    const w = weekOf(p, '2027-01-01');
    const sat = p.people.filter((x) => x.weeks[w]!.sat);
    expect(sat.length).toBeGreaterThan(0);
    for (const x of sat) expect([0, 1, 2]).toContain(x.weeks[w]!.pm);
  });

  it('tuần T3–T5 đều cao điểm: chia đều T3–T5, không về T6', () => {
    const p = month('2027-05');
    const w = weekOf(p, '2027-05-28');
    expect(([0, 1, 2] as PmDay[]).every((d) => isPeak(scheduleDay(p.weeks[w]!, d)))).toBe(true);
    for (const x of p.people) if (x.weeks[w]!.sat) expect([0, 1, 2]).toContain(x.weeks[w]!.pm);
  });

  it('xoay +1 qua tuần đặc biệt, nối tháng', () => {
    const prev = structuredClone(buildSchedulePlan('2027-01', T12, chain[0]!, []));
    const last = prev.weeks.length - 1; // 29/01: tuần đặc biệt cuối của tháng 1
    expect(isSpecial(prev.weeks[last]!, NONE)).toBe(true);
    const team = T12[2]!.teamId;
    const mates = prev.people.filter((x) => x.teamId === team && x.weeks[last]!.sat);
    const x = mates.find((m) => m.role === 'staff')!;
    for (const m of mates) m.weeks[last]!.pm = m === x ? 2 : 0;
    const feb = buildSchedulePlan('2027-02', T12, prev, []);
    const fx = feb.people.find((p) => p.userId === x.userId)!;
    const w = feb.weeks.findIndex((f, i) => fx.weeks[i]!.sat && isSpecial(f, NONE));
    expect(w).toBeGreaterThanOrEqual(0);
    expect(fx.weeks[w]!.pm).toBe(0);
  });

  it('nháp tháng trước dồn (dữ liệu cũ) → vẫn đúng hạn mức', () => {
    const prev = structuredClone(buildSchedulePlan('2027-01', T12, chain[0]!, []));
    for (const x of prev.people) for (const wk of x.weeks) if (wk.sat) wk.pm = 0;
    checkRules(buildSchedulePlan('2027-02', T12, prev, []), NONE);
  });

  it('T3–T5 đều là lễ: pm null cho cả tuần', () => {
    const days = ['2027-04-27', '2027-04-28', '2027-04-29', '2027-04-30'] as IsoDate[];
    const p = buildSchedulePlan('2027-04', T12, null, days);
    const w = weekOf(p, '2027-04-30');
    for (const x of p.people) expect(x.weeks[w]!.pm).toBeNull();
    expect(p.people.some((x) => x.weeks[w]!.sat)).toBe(true);
  });
});

describe('Cập nhật nhân sự theo luật mới', () => {
  it('người mới: tuần thường OFF T6, tuần đặc biệt T3–T5 không lễ, không về T6', () => {
    for (const p of chain) {
      const last = T12.at(-1)!;
      const without = buildSchedulePlan(p.month, T12.slice(0, -1), null, HOL);
      const out = syncSchedulePeople(without, T12, HOL);
      const x = out.people.find((y) => y.userId === last.userId)!;
      out.weeks.forEach((friday, w) => {
        const pm = x.weeks[w]!.pm;
        const at = `${p.month} ${friday}`;
        if (!x.weeks[w]!.sat) return expect(pm, at).toBeNull();
        if (!isSpecial(friday, HOLSET)) return expect(pm, at).toBe(3);
        const D = allowed(friday, HOLSET);
        if (!D.length) return expect(pm, at).toBeNull();
        expect(D, at).toContain(pm);
      });
    }
  });
});

describe('recalcFromFirstWeek theo luật mới', () => {
  it('các tuần sau tuần 1 đúng luật; nháp chưa sửa không đổi', () => {
    for (let i = 1; i < chain.length; i++) {
      const r = recalcFromFirstWeek(chain[i]!, HOL, chain[i - 1]!);
      checkRules(r, HOLSET, 1);
      expect(r, chain[i]!.month).toEqual(chain[i]);
    }
  });

  it('sửa ô tuần 1 (tuần đặc biệt) thành T4 thì lần đặc biệt kế tiếp là T5', () => {
    const jan = structuredClone(month('2027-01'));
    const team = T12[2]!.teamId;
    const last = jan.weeks.length - 1; // 29/01 đặc biệt; tuần 1 (01/01) T6 lễ
    const inLast = jan.people.filter((p) => p.teamId === team && p.weeks[last]!.sat);
    expect(inLast.length).toBeGreaterThanOrEqual(3);
    // Người đứng đầu team trong tuần cuối luôn được ngày muốn khi ngày đó còn hạn mức.
    const x = inLast[0]!;
    expect(x.weeks[0]!.sat).toBe(true);
    x.weeks[0]!.pm = 1;
    const r = recalcFromFirstWeek(jan, HOL, month('2026-12'));
    expect(r.people.find((p) => p.userId === x.userId)!.weeks[last]!.pm).toBe(2);
  });
});
