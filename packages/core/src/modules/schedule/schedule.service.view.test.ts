import { describe, expect, it } from 'vitest';
import type { CurrentUser } from '@ts24-htkh/shared';
import { Fake, H, M, S } from './schedule.service.fakes';

type Row = 'draft' | 'changed' | 'published' | 'none';

async function setup(kind: Row) {
  const f = new Fake();
  const svc = f.service();
  if (kind !== 'none') {
    await svc.create(H, '2027-06');
    const r = f.rows.get('2027-06')!;
    if (kind !== 'draft') r.published = structuredClone(r.draft);
    if (kind === 'changed') r.draft.people[0]!.weeks[0]!.sat = !r.draft.people[0]!.weeks[0]!.sat;
  }
  return svc;
}

const cases: [Row, Row, Row, Row][] = [
  // dòng DB, Trưởng phòng, Quản lý, Nhân viên
  ['draft', 'draft', 'none', 'none'],
  ['changed', 'changed', 'published', 'published'],
  ['published', 'published', 'published', 'published'],
  ['none', 'none', 'none', 'none'],
];

describe('ScheduleService.get: trạng thái theo quyền xem nháp', () => {
  it.each(cases)('dòng %s → Trưởng phòng %s, Quản lý %s, Nhân viên %s', async (kind, h, m, s) => {
    const svc = await setup(kind);
    const actors: [CurrentUser, Row][] = [
      [H, h],
      [M, m],
      [S, s],
    ];
    for (const [actor, status] of actors) {
      const v = await svc.get(actor, '2027-06');
      expect(v.status).toBe(status);
      if (actor !== H) {
        expect(v).not.toHaveProperty('draft');
        expect(v).not.toHaveProperty('version');
        expect(v).not.toHaveProperty('hasPrev');
      }
    }
  });
});
