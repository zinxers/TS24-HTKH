import type { TeamRow, UserListRow, WorkScheduleRow } from '@ts24-htkh/db';
import { isoDate, type CurrentUser, type SchedulePlan } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { ForbiddenError } from '../../errors';
import type { KpiTeamStore } from '../../unit-of-work';
import { TeamKpiService } from './team-kpi.service';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const RANGE = { from: isoDate('2026-12-16'), to: isoDate('2027-01-15') };

const actor = (id: string, role: CurrentUser['role'], teamId: string | null): CurrentUser => ({
  id,
  email: `${id}@example.com`,
  fullName: id,
  role,
  teamId,
  avatarKey: null,
});

const user = (
  id: string,
  name: string,
  role: string,
  teamId: string,
  createdAt = '2026-01-01T00:00:00Z',
) =>
  ({
    id,
    full_name: name,
    role,
    team_id: teamId,
    status: 'active',
    created_at: createdAt,
  }) as unknown as UserListRow;

const person = (userId: string, name: string, sats: boolean[]) => ({
  userId,
  name,
  role: 'staff' as const,
  teamId: A,
  teamName: 'Team A',
  weeks: sats.map((sat) => ({ sat, pm: sat ? (0 as const) : null })),
});

const dec: SchedulePlan = {
  month: '2026-12' as never,
  weeks: ['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25'].map(isoDate),
  people: [
    person('m1', 'Quản Lý Team 1', [true, true, true, true]),
    person('s1', 'Nhân Viên 1A', [true, false, false, true]),
  ],
};
const row = (plan: SchedulePlan, published: boolean) =>
  ({
    month: plan.month,
    draft: plan,
    published: published ? plan : null,
    version: 1,
  }) as WorkScheduleRow;

function service(
  now: string,
  reports: Record<string, string[]> = {},
  created: Record<string, string> = {},
) {
  const months = new Map([
    ['2026-12', row(dec, true)],
    [
      '2027-01',
      row(
        {
          ...dec,
          month: '2027-01' as never,
          weeks: ['2027-01-01', '2027-01-08', '2027-01-15'].map(isoDate),
        },
        false,
      ),
    ],
  ]);
  const kpiTeam = {
    reportDates: async (ids: string[]) =>
      ids
        .filter((id) => reports[id])
        .map((id) => ({ userId: id, days: reports[id]!.map(isoDate) })),
  } as unknown as KpiTeamStore;
  return new TeamKpiService({
    teams: {
      list: async () => [
        { id: A, name: 'Team A', short_name: 'A', sort_order: 1 } as TeamRow,
        { id: B, name: 'Team B', short_name: 'B', sort_order: 2 } as TeamRow,
      ],
    },
    users: {
      listActive: async ({ teamId }: { teamId?: string }) =>
        [
          user('m1', 'Quản Lý Team 1', 'manager', A, created.m1),
          user('s1', 'Nhân Viên 1A', 'staff', A),
          user('x', 'Khác', 'staff', B),
        ].filter((u) => u.team_id === teamId),
    } as never,
    kpiTeam,
    holidays: {
      between: async () => [{ day: isoDate('2027-01-01'), name: 'Tết Dương lịch' }],
      insertMany: async () => {},
      softDeleteDays: async () => 0,
    },
    schedules: { find: async (m) => months.get(m) ?? null },
    now: () => new Date(now),
  });
}

describe('TeamKpiService.followUp', () => {
  it('T7 tháng chưa công bố và ngày lễ không tính; T7 nghỉ theo lịch không tính', async () => {
    const f = await service('2027-01-15T03:00:00Z').followUp(actor('h', 'head', null), A, RANGE);
    expect(f.workdays).toBe(24);
    const p = (id: string) => f.people.find((x) => x.userId === id)!;
    expect(p('m1').workdays).toBe(24);
    expect(p('s1').workdays).toBe(23);
    expect(f.todayMissing).toHaveLength(2);
  });

  it('T7 tháng 12 có sat = false là null trong last8', async () => {
    const f = await service('2026-12-26T03:00:00Z', { s1: ['2026-12-17'] }).followUp(
      actor('h', 'head', null),
      A,
      RANGE,
    );
    const s1 = f.people.find((x) => x.userId === 's1')!;
    expect(s1.last8).toEqual([false, null, false, false, false, false, false, false]);
    expect(s1.reported).toBe(1);
  });

  it('quyền: Nhân viên và Quản lý team khác bị chặn, Quản lý team đó được', async () => {
    const svc = service('2027-01-15T03:00:00Z');
    await expect(svc.followUp(actor('s', 'staff', A), A, RANGE)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(svc.followUp(actor('mb', 'manager', B), A, RANGE)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect((await svc.followUp(actor('ma', 'manager', A), A, RANGE)).people).toHaveLength(2);
  });

  it('người tạo giữa kỳ tính từ ngày tạo (giờ VN)', async () => {
    const f = await service('2026-12-26T03:00:00Z', {}, { m1: '2026-12-22T18:00:00Z' }).followUp(
      actor('h', 'head', null),
      A,
      { from: isoDate('2026-12-21'), to: isoDate('2026-12-26') },
    );
    expect(f.workdays).toBe(6);
    expect(f.people.find((x) => x.userId === 'm1')).toMatchObject({ workdays: 4, missing: 4 });
  });
});
