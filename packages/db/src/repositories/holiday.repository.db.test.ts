import type { IsoDate } from '@ts24-htkh/shared';
import { afterAll, describe, expect, it } from 'vitest';
import type { Sql } from '../client';
import { adminSql, inRollback } from '../test/db';
import { HolidayRepository } from './holiday.repository';

afterAll(async () => {
  await adminSql().end();
});

const d = (s: string) => s as IsoDate;

async function actor(tx: Sql) {
  const [u] = await tx<{ id: string }[]>`
    select id from app_user where deleted_at is null order by created_at limit 1`;
  return u!.id;
}

describe('HolidayRepository', () => {
  it('insertMany rồi between trả đúng ngày theo thứ tự', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new HolidayRepository(tx);
      const me = await actor(tx);
      await repo.insertMany(
        [d('2031-02-18'), d('2031-02-16'), d('2031-02-17')],
        'Tết Nguyên đán',
        me,
      );
      await repo.insertMany([d('2031-01-01')], 'Tết Dương lịch', me);
      expect(await repo.between(d('2031-01-01'), d('2031-02-17'))).toEqual([
        { day: '2031-01-01', name: 'Tết Dương lịch' },
        { day: '2031-02-16', name: 'Tết Nguyên đán' },
        { day: '2031-02-17', name: 'Tết Nguyên đán' },
      ]);
    });
  });

  it('trùng ngày chưa xóa thì lỗi 23505', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new HolidayRepository(tx);
      const me = await actor(tx);
      await repo.insertMany([d('2031-05-01')], 'A', me);
      await expect(repo.insertMany([d('2031-05-01')], 'B', me)).rejects.toMatchObject({
        code: '23505',
      });
    });
  });

  it('softDeleteDays xóa mềm, thêm lại được', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new HolidayRepository(tx);
      const me = await actor(tx);
      await repo.insertMany([d('2031-09-01'), d('2031-09-02')], 'Quốc khánh', me);
      expect(await repo.softDeleteDays([d('2031-09-02'), d('2031-09-03')], me)).toBe(1);
      expect(await repo.between(d('2031-09-01'), d('2031-09-30'))).toEqual([
        { day: '2031-09-01', name: 'Quốc khánh' },
      ]);
      const [row] = await tx<{ deleted_by: string }[]>`
        select deleted_by from holiday where day = '2031-09-02' and deleted_at is not null`;
      expect(row!.deleted_by).toBe(me);
      await repo.insertMany([d('2031-09-02')], 'Quốc khánh', me);
      expect(await repo.between(d('2031-09-01'), d('2031-09-30'))).toHaveLength(2);
      expect(await repo.softDeleteDays([], me)).toBe(0);
    });
  });
});
