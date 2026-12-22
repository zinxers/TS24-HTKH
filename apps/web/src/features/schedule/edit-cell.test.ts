import { isoDate, type SchedulePlan } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { editedCells, toggleCell } from './edit-cell';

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

describe('editedCells', () => {
  const diff = (p: SchedulePlan) => [...editedCells(plan(), p)];
  it('đổi T7: một ô', () => {
    expect(diff(toggleCell(plan(), 'a', 1, 4))).toEqual(['sch-a-1-4']);
  });
  it('dời OFF chiều T4 sang T5: hai ô', () => {
    expect(diff(toggleCell(plan(), 'a', 0, 2))).toEqual(['sch-a-0-1', 'sch-a-0-2']);
  });
  it('bấm rồi bấm lại: không còn ô nào', () => {
    expect(diff(toggleCell(toggleCell(plan(), 'a', 1, 3), 'a', 1, 3))).toEqual([]);
  });
});
