import type { IsoDate } from '@ts24-htkh/shared';
import { afterAll, describe, expect, it } from 'vitest';
import type { Sql } from '../client';
import { adminSql, inRollback } from '../test/db';
import { AuditLogRepository } from './audit-log.repository';
import { ReportNoteRepository } from './report-note.repository';

afterAll(async () => {
  await adminSql().end();
});

const P = '2031-10-02' as IsoDate;

async function fixture(tx: Sql) {
  const [u] = await tx<{ id: string }[]>`select id from app_user where deleted_at is null order by created_at limit 1`;
  const [t] = await tx<{ id: string }[]>`select id from team order by sort_order limit 1`;
  return { actorId: u!.id, teamId: t!.id };
}

describe('ReportNoteRepository', () => {
  it('upsert lần đầu version 1, lần hai version 2 cùng dòng', async () => {
    await inRollback(adminSql(), async (tx) => {
      const { actorId, teamId } = await fixture(tx);
      const repo = new ReportNoteRepository(tx);
      const base = { type: 'WR' as const, periodStart: P, teamId, actorId, actorName: 'Tên' };
      const a = await repo.upsert({ ...base, fields: { a: 'x' }, expectedVersion: null });
      const b = await repo.upsert({ ...base, fields: { a: 'y' }, expectedVersion: 1 });
      expect([a!.version, b!.version]).toEqual([1, 2]);
      expect(b!.fields).toEqual({ a: 'y' });
      expect(b!.updatedByName).toBe('Tên');
      expect(await repo.findForUpdate('WR', P, teamId)).toMatchObject({ version: 2 });
      expect(await repo.findForUpdate('MR', P, teamId)).toBeNull();
      const [c] = await tx<{ n: number }[]>`select count(*)::int as n from report_note where period_start = ${P}::date and team_id = ${teamId}::uuid`;
      expect(c!.n).toBe(1);
    });
  });

  it('team_id null là một dòng duy nhất cho mỗi loại + kỳ', async () => {
    await inRollback(adminSql(), async (tx) => {
      const { actorId } = await fixture(tx);
      const repo = new ReportNoteRepository(tx);
      const base = { type: 'MR' as const, periodStart: P, teamId: null, actorId, actorName: 'Tên' };
      await repo.upsert({ ...base, fields: {}, expectedVersion: null });
      const second = await repo.upsert({ ...base, fields: { k: 'v' }, expectedVersion: 1 });
      expect(second!.version).toBe(2);
      await expect(
        tx`insert into report_note (report_type, period_start, team_id, updated_by, updated_by_name)
           values ('MR', ${P}::date, null, ${actorId}::uuid, 'x')`,
      ).rejects.toMatchObject({ code: '23505' });
    });
  });

  it('list trả các phạm vi của đúng loại + kỳ', async () => {
    await inRollback(adminSql(), async (tx) => {
      const { actorId, teamId } = await fixture(tx);
      const repo = new ReportNoteRepository(tx);
      const b = { periodStart: P, actorId, actorName: 'Tên', fields: { k: 'v' }, expectedVersion: null };
      await repo.upsert({ ...b, type: 'QR', teamId: null });
      await repo.upsert({ ...b, type: 'QR', teamId });
      await repo.upsert({ ...b, type: 'WR', teamId });
      await repo.upsert({ ...b, type: 'QR', teamId, periodStart: '2031-10-09' as IsoDate });
      const rows = await repo.list('QR', P);
      expect(rows.map((r) => r.teamId).sort()).toEqual([null, teamId].sort());
    });
  });

  it('latestBefore: dòng mới nhất có chữ của mỗi phạm vi, trong [from, before)', async () => {
    await inRollback(adminSql(), async (tx) => {
      const { actorId, teamId } = await fixture(tx);
      const repo = new ReportNoteRepository(tx);
      const add = (type: 'WR' | 'MR', periodStart: string, team: string | null, fields: Record<string, string>) =>
        repo.upsert({ type, periodStart: periodStart as IsoDate, teamId: team, actorId, actorName: 'Tên', fields, expectedVersion: null });
      await add('WR', '2031-09-04', null, { sla: 'ngoài khoảng' });
      await add('WR', '2031-09-11', teamId, { sla: 'cũ' });
      await add('WR', '2031-09-18', teamId, { sla: 'gần nhất' });
      await add('WR', '2031-09-25', teamId, {}); // rỗng: bỏ qua
      await add('WR', '2031-10-02', teamId, { sla: 'chính kỳ này' });
      await add('MR', '2031-09-25', teamId, { mrSla: 'loại khác' });
      const get = (from: string) => repo.latestBefore('WR', from as IsoDate, P);
      expect(await get('2031-09-11')).toEqual([{ teamId, periodStart: '2031-09-18', fields: { sla: 'gần nhất' } }]);
      expect(await get('2031-09-04')).toHaveLength(2);
      expect(await get('2031-09-04')).toContainEqual({ teamId: null, periodStart: '2031-09-04', fields: { sla: 'ngoài khoảng' } });
    });
  });

  it('nhận loại YR, vẫn chặn loại lạ', async () => {
    await inRollback(adminSql(), async (tx) => {
      const { actorId, teamId } = await fixture(tx);
      const repo = new ReportNoteRepository(tx);
      const saved = await repo.upsert({ type: 'YR', periodStart: P, teamId, actorId, actorName: 'Tên', fields: { yrKeHoach: 'x' }, expectedVersion: null });
      expect(saved!.version).toBe(1);
      expect(await repo.list('YR', P)).toHaveLength(1);
      await expect(
        tx`insert into report_note (report_type, period_start, team_id, updated_by, updated_by_name)
           values ('XR', ${P}::date, null, ${actorId}::uuid, 'x')`,
      ).rejects.toMatchObject({ code: '23514' });
    });
  });

  for (const scope of ['team', 'dept'] as const) {
    it(`xung đột trả null và giữ nguyên dòng (${scope})`, async () => {
      await inRollback(adminSql(), async (tx) => {
        const f = await fixture(tx);
        const repo = new ReportNoteRepository(tx);
        const teamId = scope === 'team' ? f.teamId : null;
        const base = { type: 'WR' as const, periodStart: P, teamId, actorId: f.actorId, actorName: 'Tên' };
        await repo.upsert({ ...base, fields: { a: '1' }, expectedVersion: null });
        expect(await repo.upsert({ ...base, fields: { a: '2' }, expectedVersion: null })).toBeNull();
        expect(await repo.upsert({ ...base, fields: { a: '3' }, expectedVersion: 5 })).toBeNull();
        expect(await repo.findForUpdate('WR', P, teamId)).toMatchObject({ version: 1, fields: { a: '1' } });
        expect(await repo.upsert({ ...base, type: 'MR', fields: { a: '5' }, expectedVersion: 1 })).toBeNull();
      });
    });
  }

  it("report_type 'XR' bị từ chối", async () => {
    await inRollback(adminSql(), async (tx) => {
      const { actorId } = await fixture(tx);
      await expect(
        tx`insert into report_note (report_type, period_start, updated_by, updated_by_name)
           values ('XR', ${P}::date, ${actorId}::uuid, 'x')`,
      ).rejects.toMatchObject({ code: '23514' });
    });
  });

  it('bảng report_note bật RLS', async () => {
    const [r] = await adminSql()<{ rls: boolean }[]>`
      select relrowsecurity as rls from pg_class where oid = 'public.report_note'::regclass`;
    expect(r!.rls).toBe(true);
  });

  it('lưu chữ team + ghi audit (target_id null) trong một transaction', async () => {
    await inRollback(adminSql(), async (tx) => {
      const { actorId, teamId } = await fixture(tx);
      await new ReportNoteRepository(tx).upsert({
        type: 'WR', periodStart: P, teamId, actorId, actorName: 'Tên', fields: { a: 'x' }, expectedVersion: null,
      });
      await new AuditLogRepository(tx).record({
        actorId, action: 'report.note.save', targetId: null, detail: { scope: teamId, keys: ['a'] },
      });
      const [n] = await tx<{ n: number }[]>`select count(*)::int as n from report_note where team_id = ${teamId}::uuid`;
      const [a] = await tx<{ n: number }[]>`select count(*)::int as n from audit_log where action = 'report.note.save' and target_id is null`;
      expect([n!.n, a!.n]).toEqual([1, 1]);
    });
  });
});
