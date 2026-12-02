import { isoDate, type SchedulePlan } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { toggleCell } from './edit-cell';

const plan = (): SchedulePlan => ({
  month: '2026-12',
  weeks: [isoDate('2026-12-04'), isoDate('2026-12-11')],
  people: [
    {
      userId: 'a',
      name: 'A',
      role: 'staff',
      teamId: null,
      teamName: null,
      weeks: [
        { sat: true, pm: 1 },
        { sat: false, pm: null },
      ],
    },
  ],
});

describe('toggleCell', () => {
  it('T3–T6: bấm ngày khác → OFF chiều ngày đó; không đổi T7', () => {
    const p = plan();
    const next = toggleCell(p, 'a', 0, 3);
    expect(next.people[0]!.weeks[0]).toEqual({ sat: true, pm: 3 });
    expect(p.people[0]!.weeks[0]).toEqual({ sat: true, pm: 1 });
  });

  it('T3–T6: bấm lại ngày đang OFF chiều → bỏ OFF', () => {
    expect(toggleCell(plan(), 'a', 0, 1).people[0]!.weeks[0]).toEqual({ sat: true, pm: null });
  });

  it('T7: đảo làm/nghỉ, không đổi OFF chiều; tuần và người khác giữ nguyên', () => {
    const next = toggleCell(plan(), 'a', 1, 4);
    expect(next.people[0]!.weeks[1]).toEqual({ sat: true, pm: null });
    expect(next.people[0]!.weeks[0]).toEqual({ sat: true, pm: 1 });
  });
});
