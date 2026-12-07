import type { SchedulePlan } from '@ts24-htkh/shared';
import { afterAll, describe, expect, it } from 'vitest';
import type { Sql } from '../client';
import { adminSql, inRollback } from '../test/db';
import { WorkScheduleRepository } from './work-schedule.repository';

afterAll(async () => {
  await adminSql().end();
});

const plan = (month: string, sat: boolean): SchedulePlan =>
  ({
    month,
    weeks: ['2031-10-03'],
    people: [
      {
        userId: 'x',
        name: 'A',
        role: 'staff',
        teamId: null,
        teamName: null,
        weeks: [{ sat, pm: sat ? 0 : null }],
      },
    ],
  }) as SchedulePlan;

async function actor(tx: Sql) {
  const [u] = await tx<{ id: string; full_name: string }[]>`
    select id, full_name from app_user where deleted_at is null order by created_at limit 1`;
  return u!;
}

describe('WorkScheduleRepository', () => {
  it('insert, lưu nháp theo version, công bố', async () => {
    await inRollback(adminSql(), async (tx) => {
      const u = await actor(tx);
      const repo = new WorkScheduleRepository(tx);
      const a = await repo.insert('2031-10', plan('2031-10', true), u.id);
      expect(a).toMatchObject({
        month: '2031-10',
        version: 1,
        published: null,
        publishedAt: null,
        publishedByName: null,
      });
      expect(a.draft).toEqual(plan('2031-10', true));

      const b = await repo.saveDraft('2031-10', plan('2031-10', false), u.id, 1);
      expect(b).toMatchObject({ version: 2, draft: plan('2031-10', false) });

      expect(await repo.saveDraft('2031-10', plan('2031-10', true), u.id, 1)).toBeNull();
      expect((await repo.find('2031-10'))!.draft).toEqual(plan('2031-10', false));

      expect(await repo.publish('2031-10', u.id, 1)).toBeNull();
      const c = await repo.publish('2031-10', u.id, 2);
      expect(c).toMatchObject({
        version: 3,
        published: plan('2031-10', false),
        publishedByName: u.full_name,
      });
      expect(c!.publishedAt).not.toBeNull();
      expect((await repo.find('2031-10'))!.publishedByName).toBe(u.full_name);
    });
  });

  it('find tháng chưa có trả null; latestMonth trả tháng lớn nhất', async () => {
    await inRollback(adminSql(), async (tx) => {
      const u = await actor(tx);
      const repo = new WorkScheduleRepository(tx);
      expect(await repo.find('2031-10')).toBeNull();
      await repo.insert('2031-10', plan('2031-10', true), u.id);
      await repo.insert('2031-12', plan('2031-12', true), u.id);
      await repo.insert('2031-11', plan('2031-11', true), u.id);
      expect(await repo.latestMonth()).toBe('2031-12');
    });
  });

  it('insert trùng tháng ném lỗi', async () => {
    await inRollback(adminSql(), async (tx) => {
      const u = await actor(tx);
      const repo = new WorkScheduleRepository(tx);
      await repo.insert('2031-10', plan('2031-10', true), u.id);
      await expect(repo.insert('2031-10', plan('2031-10', true), u.id)).rejects.toMatchObject({
        code: '23505',
      });
    });
  });

  it('lockCreate: transaction sau chờ transaction trước xong', async () => {
    const order: string[] = [];
    // Mở sẵn connection của transaction sau, để nó xin khóa ngay khi transaction trước giữ khóa.
    let secondReady!: () => void;
    const ready = new Promise<void>((r) => (secondReady = r));
    let firstLocked!: () => void;
    const locked = new Promise<void>((r) => (firstLocked = r));
    const second = inRollback(adminSql(), async (tx) => {
      await tx`select 1`;
      secondReady();
      await locked;
      await new WorkScheduleRepository(tx).lockCreate();
      order.push('second locked');
    });
    await ready;
    const first = inRollback(adminSql(), async (tx) => {
      await new WorkScheduleRepository(tx).lockCreate();
      firstLocked();
      await new Promise((r) => setTimeout(r, 200));
      order.push('first done');
    });
    await Promise.all([first, second]);
    expect(order).toEqual(['first done', 'second locked']);
  });
});
