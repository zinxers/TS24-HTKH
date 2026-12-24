// Store giả dùng chung cho test ScheduleService.
import type { AuditEntry, TeamRow, UserListRow, WorkScheduleRow } from '@ts24-htkh/db';
import type { CurrentUser, Holiday, SchedulePlan } from '@ts24-htkh/shared';
import type {
  HolidayStore,
  Repos,
  TeamStore,
  UnitOfWork,
  WorkScheduleStore,
} from '../../unit-of-work';
import { readFileSync } from 'node:fs';
import { fakeActors } from '../auth/lock-actor.fakes';
import type { TemplateStore } from '../reports/template-store';
import { ScheduleService, type ScheduleUserStore } from './schedule.service';

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const T1 = uid(901);
export const T2 = uid(902);

export const actor = (
  id: string,
  role: CurrentUser['role'],
  teamId: string | null,
): CurrentUser => ({
  id,
  email: `${id}@example.com`,
  fullName: `Tên ${id}`,
  role,
  teamId,
  avatarKey: null,
});
export const H = actor(uid(1), 'head', null);
export const M = actor(uid(2), 'manager', T1);
export const S = actor(uid(4), 'staff', T1);

const user = (n: number, name: string, role: string, teamId: string | null, status = 'active') =>
  ({
    id: uid(n),
    full_name: name,
    role,
    team_id: teamId,
    status,
    team_name: teamId === T1 ? 'Team 1' : teamId ? 'Team 2' : null,
  }) as UserListRow;

export class Fake {
  people: UserListRow[] = [
    user(1, 'Trưởng Phòng', 'head', null),
    user(2, 'Quản Lý Một', 'manager', T1),
    user(3, 'Quản Lý Hai', 'manager', T2),
    user(4, 'An', 'staff', T1),
    user(5, 'Bình', 'staff', T1),
    user(6, 'Chi', 'staff', T2),
    user(7, 'Dũng', 'staff', T2),
    user(8, 'Khóa', 'staff', T2, 'locked'),
  ];
  teamRows = [
    { id: T2, name: 'Team 2', short_name: 'T2', sort_order: 2 } as TeamRow,
    { id: T1, name: 'Team 1', short_name: 'T1', sort_order: 1 } as TeamRow,
  ];
  templates: TemplateStore = {
    load: async (name) =>
      new Uint8Array(readFileSync(new URL(`../../../../../templates/${name}.xlsx`, import.meta.url))),
  };
  rows = new Map<string, WorkScheduleRow>();
  holidayRows: Holiday[] = [];
  now = new Date('2027-06-09T03:00:00Z');
  holidays: HolidayStore = {
    between: async (from, to) => this.holidayRows.filter((h) => h.day >= from && h.day <= to),
    insertMany: async () => {},
    softDeleteDays: async () => 0,
  };
  audits: AuditEntry[] = [];
  actors = fakeActors(H, M, S);

  users: ScheduleUserStore = { listActive: async () => this.people };
  teams: TeamStore = { list: async () => this.teamRows };
  schedules: WorkScheduleStore = {
    find: async (month) => structuredClone(this.rows.get(month) ?? null),
    lockCreate: async () => {},
    latestMonth: async () => [...this.rows.keys()].sort().at(-1) ?? null,
    insert: async (month, draft) => {
      if (this.rows.has(month)) throw Object.assign(new Error('duplicate'), { code: '23505' });
      this.set(month, draft, 1);
      return structuredClone(this.rows.get(month)!);
    },
    saveDraft: async (month, draft, _actorId, expected) => {
      const r = this.rows.get(month);
      if (!r || r.version !== expected) return null;
      Object.assign(r, { draft: structuredClone(draft), version: r.version + 1 });
      return structuredClone(r);
    },
    publish: async (month, _actorId, expected) => {
      const r = this.rows.get(month);
      if (!r || r.version !== expected) return null;
      Object.assign(r, {
        published: structuredClone(r.draft),
        version: r.version + 1,
        publishedAt: '2027-06-01T03:00:00.000Z',
        publishedByName: 'Trưởng Phòng',
      });
      return structuredClone(r);
    },
  };

  /** Tên các hàm `schedules.*` đã gọi trong transaction, theo thứ tự. */
  txCalls: string[] = [];

  uow: UnitOfWork = {
    transaction: (fn) =>
      fn({
        users: this.actors.users,
        // Proxy ghi tên hàm và gọi với this = store gốc, đúng cả với method kiểu class.
        schedules: new Proxy(this.schedules, {
          get: (target, key, receiver) => {
            const v: unknown = Reflect.get(target, key, receiver);
            if (typeof v !== 'function') return v;
            return (...a: unknown[]) => {
              this.txCalls.push(String(key));
              return (v as (...x: unknown[]) => unknown).apply(target, a);
            };
          },
        }),
        audit: { record: async (e) => void this.audits.push(e) },
      } as Repos),
  };

  set(month: string, draft: SchedulePlan, version: number) {
    this.rows.set(month, {
      month,
      draft: structuredClone(draft),
      published: null,
      version,
      updatedAt: '2027-06-01T03:00:00.000Z',
      publishedAt: null,
      publishedByName: null,
    });
  }

  service() {
    return new ScheduleService({
      users: this.users,
      teams: this.teams,
      schedules: this.schedules,
      uow: this.uow,
      templates: this.templates,
      holidays: this.holidays,
      now: () => this.now,
    });
  }
}

export const err = async (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: unknown) => e,
  );
