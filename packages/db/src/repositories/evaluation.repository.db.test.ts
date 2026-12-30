import { type ApprovedEvaluation, EMPTY_SCORES, type Scores } from '@ts24-htkh/shared';
import { afterAll, describe, expect, it } from 'vitest';
import type { Sql } from '../client';
import { appSql, inRollback } from '../test/db';
import { EvaluationRepository } from './evaluation.repository';

afterAll(async () => {
  await appSql().end();
});

const M = '2031-10';
const scores: Scores = { csat: 14.5, qa: 17, sla: 13, solved: 8, reopen: 7, tagging: 9, notes: 9, discipline: 4 };

async function people(tx: Sql) {
  const [head] = await tx<{ id: string; full_name: string }[]>`
    select id, full_name from app_user where role = 'head' and deleted_at is null`;
  const staff = await tx<{ id: string; team_id: string; full_name: string }[]>`
    select id, team_id, full_name from app_user where role = 'staff' and deleted_at is null order by email limit 2`;
  return { head: head!, a: staff[0]!, b: staff[1]! };
}

const run = (fn: (repo: EvaluationRepository, tx: Sql, p: Awaited<ReturnType<typeof people>>) => Promise<void>) =>
  inRollback(appSql(), async (tx) => fn(new EvaluationRepository(tx), tx, await people(tx)));

const input = (p: { id: string; team_id: string }, patch: object = {}) => ({
  userId: p.id,
  teamId: p.team_id,
  scores,
  surplus: false,
  excluded: false,
  work: 'Trực tổng đài',
  ...patch,
});

describe('EvaluationRepository', () => {
  it('lockMonth tạo dòng một lần, version 0; findMonth tháng chưa có là null', () =>
    run(async (repo) => {
      expect(await repo.findMonth(M)).toBeNull();
      const empty = { month: M, submissions: {}, approved: null, approvedAt: null, approvedByName: null, version: 0 };
      expect(await repo.lockMonth(M)).toEqual(empty);
      await repo.bumpMonth(M);
      expect(await repo.lockMonth(M)).toEqual({ ...empty, version: 1 });
    }));

  it('saveRow thêm mới, sửa đúng version, từ chối version lệch', () =>
    run(async (repo, _tx, { head, a }) => {
      expect(await repo.saveRow(M, input(a), null, head.id)).toBe(true);
      const [row] = await repo.listRows(M);
      expect(row).toMatchObject({ userId: a.id, teamId: a.team_id, fullName: a.full_name, role: 'staff', version: 1 });
      expect(row!.scores).toEqual(scores); // number, không phải chuỗi
      expect(await repo.saveRow(M, input(a), null, head.id)).toBe(false);
      expect(await repo.saveRow(M, input(a, { scores: EMPTY_SCORES, surplus: true }), 1, head.id)).toBe(true);
      expect((await repo.listRows(M))[0]).toMatchObject({ scores: EMPTY_SCORES, surplus: true, version: 2 });
      expect(await repo.saveRow(M, input(a, { work: 'Ghi đè' }), 1, head.id)).toBe(false);
      expect((await repo.listRows(M))[0]).toMatchObject({ work: 'Trực tổng đài', version: 2 });
    }));

  it('saveRow đổi được team (dòng Trưởng phòng là null)', () =>
    run(async (repo, _tx, { head, a }) => {
      await repo.saveRow(M, input(a), null, head.id);
      expect(await repo.saveRow(M, input(a, { teamId: null }), 1, head.id)).toBe(true);
      expect((await repo.listRows(M))[0]!.teamId).toBeNull();
    }));

  it('DB chặn điểm vượt mức', async () => {
    await expect(
      run(async (repo, _tx, { head, a }) => {
        await repo.saveRow(M, input(a, { scores: { ...scores, csat: 20.5 } }), null, head.id);
      }),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('listRows vẫn trả người đã khóa, đã xóa', () =>
    run(async (repo, tx, { head, a, b }) => {
      await repo.saveRow(M, input(a), null, head.id);
      await repo.saveRow(M, input(b), null, head.id);
      await tx`update app_user set status = 'locked' where id = ${a.id}`;
      await tx`update app_user set deleted_at = now(), deleted_by = ${head.id} where id = ${b.id}`;
      expect((await repo.listRows(M)).map((r) => r.userId).sort()).toEqual([a.id, b.id].sort());
    }));

  it('latestWork lấy chữ khác rỗng gần nhất trước tháng', () =>
    run(async (repo, _tx, { head, a, b }) => {
      await repo.saveRow('2031-07', input(a, { work: 'Tháng 7' }), null, head.id);
      await repo.saveRow('2031-08', input(a, { work: 'Tháng 8' }), null, head.id);
      await repo.saveRow('2031-09', input(a, { work: '' }), null, head.id);
      await repo.saveRow(M, input(a, { work: 'Tháng 10' }), null, head.id);
      expect(await repo.latestWork(M, [a.id, b.id])).toEqual(new Map([[a.id, 'Tháng 8']]));
      expect(await repo.latestWork(M, [])).toEqual(new Map());
    }));

  /** Ảnh chụp tối thiểu: latestWork chỉ đọc userId và work. */
  const approvedOf = (month: string, headId: string, rows: { userId: string; work: string }[], headWork = '') =>
    ({ month, head: { userId: headId, work: headWork }, teams: [{ id: 't', name: 'Team', rows }] }) as unknown as ApprovedEvaluation;

  it('latestWork, tháng đã duyệt: lấy chữ của bản đã duyệt', () =>
    run(async (repo, _tx, { head, a }) => {
      await repo.lockMonth('2031-09');
      await repo.saveRow('2031-09', input(a, { work: 'Bản duyệt' }), null, head.id);
      await repo.setApproved('2031-09', approvedOf('2031-09', head.id, [{ userId: a.id, work: 'Bản duyệt' }]), head.id);
      await repo.saveRow('2031-09', input(a, { work: 'Đang sửa' }), 1, head.id);
      expect(await repo.latestWork(M, [a.id])).toEqual(new Map([[a.id, 'Bản duyệt']]));
    }));

  it('latestWork, người không có trong bản đã duyệt: lấy tháng trước đó', () =>
    run(async (repo, _tx, { head, a, b }) => {
      await repo.saveRow('2031-08', input(a, { work: 'Tháng 8' }), null, head.id);
      await repo.lockMonth('2031-09');
      await repo.setApproved('2031-09', approvedOf('2031-09', head.id, [{ userId: b.id, work: 'Khác' }]), head.id);
      await repo.saveRow('2031-09', input(a, { work: 'Thêm sau' }), null, head.id);
      expect(await repo.latestWork(M, [a.id])).toEqual(new Map([[a.id, 'Tháng 8']]));
    }));

  it('latestWork, đã chuyển team: không có chữ', () =>
    run(async (repo, tx, { head, a }) => {
      await repo.saveRow('2031-09', input(a), null, head.id);
      const [other] = await tx<{ id: string }[]>`select id from team where id <> ${a.team_id} limit 1`;
      await tx`update app_user set team_id = ${other!.id} where id = ${a.id}`;
      expect(await repo.latestWork(M, [a.id])).toEqual(new Map());
    }));

  it('latestWork, Trưởng phòng: lấy từ dòng Trưởng phòng, cả khi đã duyệt', () =>
    run(async (repo, _tx, { head }) => {
      const row = { id: head.id, team_id: null as unknown as string };
      await repo.lockMonth('2031-09');
      await repo.saveRow('2031-09', input(row, { scores: EMPTY_SCORES, work: 'Điều hành' }), null, head.id);
      expect(await repo.latestWork(M, [head.id])).toEqual(new Map([[head.id, 'Điều hành']]));
      await repo.setApproved('2031-09', approvedOf('2031-09', head.id, [], 'Điều hành'), head.id);
      await repo.saveRow('2031-09', input(row, { scores: EMPTY_SCORES, work: 'Đang sửa' }), 1, head.id);
      expect(await repo.latestWork(M, [head.id])).toEqual(new Map([[head.id, 'Điều hành']]));
    }));

  it('setSubmission giữ các team khác; setApproved lưu ảnh chụp và người duyệt', () =>
    run(async (repo, _tx, { head, a, b }) => {
      await repo.lockMonth(M);
      const s = { by: head.id, byName: head.full_name, at: '2031-10-20T01:00:00.000Z' };
      await repo.setSubmission(M, 'team-1', s);
      await repo.setSubmission(M, 'team-2', { ...s, byName: b.full_name });
      const row = {
        userId: a.id,
        employeeCode: '0417',
        fullName: a.full_name,
        role: 'staff' as const,
        scores,
        surplus: false,
        excluded: false,
        work: '',
      };
      const approved: ApprovedEvaluation = {
        month: M,
        head: { ...row, userId: head.id, role: 'head', scores: EMPTY_SCORES },
        teams: [{ id: a.team_id, name: 'Team', rows: [row] }],
      };
      await repo.setApproved(M, approved, head.id);
      const m = (await repo.findMonth(M))!;
      expect(m.submissions).toEqual({ 'team-1': s, 'team-2': { ...s, byName: b.full_name } });
      expect(m).toMatchObject({ approved, approvedByName: head.full_name, version: 0 });
      expect(m.approvedAt).toMatch(/^\d{4}-.*Z$/);
    }));
});
