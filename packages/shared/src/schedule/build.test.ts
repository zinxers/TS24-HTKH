import { describe, expect, it } from 'vitest';
import { buildSchedulePlan, plannedPm, recalcFromFirstWeek } from './build';
import { T12 } from './fixtures';
import { cellText, isManager, isPeak, scheduleDay, type PmDay, type SchedulePlan } from './index';

const dec = buildSchedulePlan('2026-12', T12, null);
const jan = buildSchedulePlan('2027-01', T12, dec);
const byName = (p: SchedulePlan, name: string) => p.people.find((x) => x.name === name)!;

function eachWeekInvariants(p: SchedulePlan) {
  p.weeks.forEach((_, w) => {
    expect(p.people.filter((x) => isManager(x) && x.weeks[w]!.sat)).toHaveLength(2);
    for (const d of [0, 1, 2, 3] as PmDay[]) {
      expect(
        p.people.filter((x) => isManager(x) && x.weeks[w]!.pm === d).length,
      ).toBeLessThanOrEqual(2);
    }
  });
  for (const x of p.people) for (const wk of x.weeks) expect(wk.sat).toBe(wk.pm !== null);
}

describe('buildSchedulePlan tháng đầu (12/2026)', () => {
  it('đúng các tuần và luật cơ bản', () => {
    expect(dec.month).toBe('2026-12');
    expect(dec.weeks).toEqual(['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']);
    expect(dec.people).toHaveLength(21);
    eachWeekInvariants(dec);
  });

  it('tuần 1 Trưởng phòng và Quản lý team 2 trực T7', () => {
    const names = dec.people.filter((x) => isManager(x) && x.weeks[0]!.sat).map((x) => x.name);
    expect(names.sort()).toEqual(['Trưởng Phòng Mẫu', 'Quản Lý Team 2'].sort());
  });

  it('không ai OFF chiều ngày cao điểm 25/12', () => {
    for (const x of dec.people) expect(x.weeks[3]!.pm).not.toBe(3);
  });

  it('tuần 1–3: trong mỗi nhóm team × QL/NV, người OFF chiều chia đều 4 ngày', () => {
    for (let w = 0; w < 3; w++) {
      const groups = new Map<string, number[]>();
      for (const x of dec.people) {
        const pm = x.weeks[w]!.pm;
        if (pm === null) continue;
        const key = `${x.teamId}|${isManager(x)}`;
        const c = groups.get(key) ?? [0, 0, 0, 0];
        c[pm]!++;
        groups.set(key, c);
      }
      for (const c of groups.values())
        expect(Math.max(...c) - Math.min(...c)).toBeLessThanOrEqual(1);
    }
  });

  it('thứ tự dòng: Trưởng phòng, rồi từng team: Quản lý, Nhân viên', () => {
    expect(dec.people[0]!.role).toBe('head');
    expect(dec.people[1]!.name).toBe('Quản Lý Team 1');
    expect(
      dec.people
        .slice(2, 7)
        .every((x) => x.role === 'staff' && x.teamName === 'Thuế, Kế toán & HTQL'),
    ).toBe(true);
    expect(dec.people[7]!.name).toBe('Quản Lý Team 2');
    expect(dec.people[14]!.name).toBe('Quản Lý Team 3');
  });

  it('không phụ thuộc thứ tự đầu vào', () => {
    expect(buildSchedulePlan('2026-12', [...T12].reverse(), null)).toEqual(dec);
  });
});

describe('buildSchedulePlan tháng sau (01/2027, 5 tuần)', () => {
  it('5 tuần và luật cơ bản', () => {
    expect(jan.weeks).toEqual([
      '2027-01-01',
      '2027-01-08',
      '2027-01-15',
      '2027-01-22',
      '2027-01-29',
    ]);
    eachWeekInvariants(jan);
  });

  it('T7 nối tiếp xen kẽ từ tháng 12', () => {
    for (const x of jan.people) expect(x.weeks[0]!.sat).toBe(!byName(dec, x.name).weeks[3]!.sat);
  });

  it('OFF chiều nối tiếp tháng 12 (+1); ô tháng 12 bị đẩy vì cao điểm thì nối từ ngày dự kiến', () => {
    const planned = plannedPm(dec, null);
    for (const x of jan.people) {
      const i = dec.people.findIndex((y) => y.name === x.name);
      const lastW = dec.people[i]!.weeks.findLastIndex((w) => w.sat);
      const pm = dec.people[i]!.weeks[lastW]!.pm!;
      const want0 = planned[i]![lastW]!;
      const prev = isPeak(scheduleDay(dec.weeks[lastW]!, want0)) ? want0 : pm;
      const w = x.weeks.findIndex((k) => k.sat);
      const want = ((prev + 1) % 4) as PmDay;
      if (!isPeak(scheduleDay(jan.weeks[w]!, want))) expect(x.weeks[w]!.pm).toBe(want);
    }
  });

  it('tuần 29/01 (T3–T6 đều cao điểm) vẫn xếp OFF chiều cho người làm T7', () => {
    for (const x of jan.people) if (x.weeks[4]!.sat) expect(x.weeks[4]!.pm).not.toBeNull();
  });

  it('giữ thứ tự Nhân viên như tháng 12', () => {
    expect(jan.people.map((x) => x.userId)).toEqual(dec.people.map((x) => x.userId));
  });
});

describe('buildSchedulePlan chuỗi tháng 12/2026 → 09/2027', () => {
  const months = ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09'] as const;
  const chain: SchedulePlan[] = [dec];
  for (const m of months) chain.push(buildSchedulePlan(m, T12, chain.at(-1)!));

  it('07/2027 tuần 3 không dồn OFF chiều vào một ngày', () => {
    const jul = chain[7]!;
    expect(jul.month).toBe('2027-07');
    const c = [0, 0, 0, 0];
    for (const x of jul.people) if (x.weeks[2]!.pm !== null) c[x.weeks[2]!.pm!]!++;
    expect(Math.max(...c) - Math.min(...c)).toBeLessThanOrEqual(2);
  });

  it('tuần không chạm cao điểm: OFF chiều chia đều (lệch tối đa 2)', () => {
    for (const p of chain)
      p.weeks.forEach((friday, w) => {
        if (([0, 1, 2, 3] as PmDay[]).some((d) => isPeak(scheduleDay(friday, d)))) return;
        const c = [0, 0, 0, 0];
        for (const x of p.people) if (x.weeks[w]!.pm !== null) c[x.weeks[w]!.pm!]!++;
        expect(Math.max(...c) - Math.min(...c), `${p.month} tuần ${w + 1}`).toBeLessThanOrEqual(2);
      });
  });

  it('Tính lại nháp chưa sửa trong chuỗi: không đổi ô nào', () => {
    for (let i = 1; i < chain.length; i++)
      expect(recalcFromFirstWeek(chain[i]!, [], chain[i - 1]!), chain[i]!.month).toEqual(chain[i]);
  });
});

describe('plannedPm', () => {
  it('khác pm thực tế đúng ở ô bị đổi vì cao điểm', () => {
    const planned = plannedPm(dec, null);
    dec.people.forEach((x, i) => {
      expect(planned[i]![0]).toBe(x.weeks[0]!.pm);
      x.weeks.forEach((wk, w) => {
        const p = planned[i]![w]!;
        if (p !== null && isPeak(scheduleDay(dec.weeks[w]!, p))) expect(wk.pm).not.toBe(p);
        else expect(wk.pm).toBe(p);
      });
    });
    expect(planned.some((r) => r[3] === 3)).toBe(true);
  });
});

describe('buildSchedulePlan có ngày lễ', () => {
  const plain = buildSchedulePlan('2027-04', T12, null);
  const w30 = plain.weeks.indexOf('2027-04-30' as never);

  it('lễ T6 30/04: không ai OFF chiều ngày đó', () => {
    const p = buildSchedulePlan('2027-04', T12, null, ['2027-04-30' as never]);
    for (const x of p.people) expect(x.weeks[w30]!.pm).not.toBe(3);
  });

  it('lễ T7 01/05: sat và pm y hệt khi không có lễ', () => {
    const p = buildSchedulePlan('2027-04', T12, null, ['2027-05-01' as never]);
    expect(p).toEqual(plain);
  });

  it('cả 4 ngày T3–T6 là lễ: mọi pm của tuần là null', () => {
    const days = ['2027-04-27', '2027-04-28', '2027-04-29', '2027-04-30'] as never[];
    const p = buildSchedulePlan('2027-04', T12, null, days);
    for (const x of p.people) expect(x.weeks[w30]!.pm).toBeNull();
    expect(p.people.some((x) => x.weeks[w30]!.sat)).toBe(true);
  });
});

describe('cellText có ngày lễ', () => {
  it('T6 lễ ghi Nghỉ lễ', () => expect(cellText({ sat: true, pm: 3 }, 3, true)).toBe('Nghỉ lễ'));
  it('T7 lễ giữ Làm việc', () =>
    expect(cellText({ sat: true, pm: null }, 4, true)).toBe('Làm việc'));
  it('không lễ như cũ', () => expect(cellText({ sat: true, pm: 3 }, 3)).toBe('OFF CHIỀU'));
});

describe('recalcFromFirstWeek', () => {
  const staffIdx = dec.people.findIndex((x) => x.role === 'staff');
  const withWeek1 = (i: number, wk: { sat: boolean; pm: PmDay | null }): SchedulePlan => {
    const p = structuredClone(dec);
    p.people[i]!.weeks[0] = wk;
    return p;
  };

  it('giữ nguyên tuần 1 và danh sách người', () => {
    const s = dec.people[staffIdx]!.weeks[0]!.sat;
    const edited = withWeek1(staffIdx, { sat: !s, pm: s ? null : 0 });
    const r = recalcFromFirstWeek(edited);
    expect(r.people.map((p) => p.weeks[0])).toEqual(edited.people.map((p) => p.weeks[0]));
    expect(r.people.map((p) => p.userId)).toEqual(dec.people.map((p) => p.userId));
  });

  it('T7 đảo từ tuần 1', () => {
    const s = dec.people[staffIdx]!.weeks[0]!.sat;
    const r = recalcFromFirstWeek(withWeek1(staffIdx, { sat: !s, pm: s ? null : 0 }));
    expect(r.people[staffIdx]!.weeks.map((w) => w.sat)).toEqual([!s, s, !s, s]);
  });

  it('OFF chiều xoay tiếp từ tuần 1', () => {
    const r = recalcFromFirstWeek(withWeek1(staffIdx, { sat: true, pm: 2 }));
    const x = r.people[staffIdx]!;
    expect(x.weeks[1]).toEqual({ sat: false, pm: null });
    expect(x.weeks[2]).toEqual({ sat: true, pm: 3 });
  });

  it('tuần 1 trực T7 mà pm null: không lỗi, tuần sau vẫn có OFF', () => {
    const r = recalcFromFirstWeek(withWeek1(staffIdx, { sat: true, pm: null }));
    const w3 = r.people[staffIdx]!.weeks[2]!;
    expect(w3.sat).toBe(true);
    expect(w3.pm).not.toBeNull();
  });

  it('tránh cao điểm và ngày lễ', () => {
    expect(recalcFromFirstWeek(dec).people.filter((x) => x.weeks[3]!.pm === 3)).toHaveLength(0);
    const h = recalcFromFirstWeek(dec, ['2026-12-16' as never]);
    for (const x of h.people) expect(x.weeks[2]!.pm).not.toBe(1);
  });

  it('nháp chưa sửa vẫn đúng luật', () => eachWeekInvariants(recalcFromFirstWeek(dec)));

  it('tháng chỉ 1 tuần trả nguyên plan', () => {
    const one: SchedulePlan = {
      ...dec,
      weeks: dec.weeks.slice(0, 1),
      people: dec.people.map((p) => ({ ...p, weeks: p.weeks.slice(0, 1) })),
    };
    expect(recalcFromFirstWeek(one)).toEqual(one);
  });

  it('không đổi plan đầu vào', () => {
    const before = structuredClone(dec);
    recalcFromFirstWeek(dec, ['2026-12-16' as never]);
    expect(dec).toEqual(before);
  });
});

describe('recalcFromFirstWeek nối tháng trước (tuần 1 chạm cao điểm)', () => {
  it('nháp 01/2027 chưa sửa: tính lại không đổi ô nào', () => {
    expect(recalcFromFirstWeek(jan, [], dec)).toEqual(jan);
  });

  it('nháp 01/2027 chưa sửa: tuần 3 không dồn OFF chiều vào một ngày', () => {
    const r = recalcFromFirstWeek(jan, [], dec);
    const c = [0, 0, 0, 0];
    for (const x of r.people) if (x.weeks[2]!.pm !== null) c[x.weeks[2]!.pm!]!++;
    expect(Math.max(...c) - Math.min(...c)).toBeLessThanOrEqual(2);
  });
});
