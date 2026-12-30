// Store giả dùng chung cho test EvaluationService. Transaction hoàn tác khi ném lỗi, như DB thật.
import type { AuditEntry, EvaluationMonthRow, EvaluationScoreRow, TeamRow, UserListRow } from '@ts24-htkh/db';
import { type CurrentUser, EMPTY_SCORES, type Role, SCORE_KEYS, type Scores } from '@ts24-htkh/shared';
import { readFileSync } from 'node:fs';
import type { EvaluationStore, Repos, TeamStore, UnitOfWork } from '../../unit-of-work';
import { fakeActors } from '../auth/lock-actor.fakes';
import type { TemplateStore } from '../reports/template-store';
import { EvaluationService } from './evaluation.service';

export const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const T1 = uid(901);
export const T2 = uid(902);
export const MONTH = '2026-12';

export const S = (v: number[]): Scores => Object.fromEntries(SCORE_KEYS.map((k, i) => [k, v[i]!])) as Scores;
export const FULL = S([16, 16, 14, 8, 8, 9, 8, 5]);

const actor = (id: string, fullName: string, role: Role, teamId: string | null): CurrentUser => ({
  id,
  email: `${id}@example.com`,
  fullName,
  role,
  teamId,
  avatarKey: null,
});
export const H = actor(uid(1), 'Trưởng Phòng', 'head', null);
export const M1 = actor(uid(2), 'Quản Lý Một', 'manager', T1);
export const M2 = actor(uid(3), 'Quản Lý Hai', 'manager', T2);
export const AN = actor(uid(4), 'An', 'staff', T1);

export const user = (n: number, name: string, role: Role, teamId: string | null, status = 'active') =>
  ({
    id: uid(n),
    full_name: name,
    role,
    team_id: teamId,
    status,
    employee_code: `0${n}`,
    team_name: teamId === T1 ? 'Team 1' : teamId ? 'Team 2' : null,
  }) as UserListRow;

export const TEAMS = [
  { id: T1, name: 'Team 1', short_name: 'T1', sort_order: 1 } as TeamRow,
  { id: T2, name: 'Team 2', short_name: 'T2', sort_order: 2 } as TeamRow,
];

export const scoreRow = (n: number, name: string, role: Role, teamId: string | null, patch: Partial<EvaluationScoreRow> = {}): EvaluationScoreRow => ({
  userId: uid(n),
  teamId,
  employeeCode: `0${n}`,
  fullName: name,
  role,
  scores: FULL,
  surplus: false,
  excluded: false,
  work: '',
  version: 1,
  ...patch,
});

type StoredRow = Pick<EvaluationScoreRow, 'userId' | 'teamId' | 'scores' | 'surplus' | 'excluded' | 'work' | 'version'>;

export class Fake {
  people: UserListRow[] = [
    user(1, 'Trưởng Phòng', 'head', null),
    user(2, 'Quản Lý Một', 'manager', T1),
    user(3, 'Quản Lý Hai', 'manager', T2),
    user(4, 'An', 'staff', T1),
    user(5, 'Bình', 'staff', T2),
    user(8, 'Khóa', 'staff', T2, 'locked'),
  ];
  actors = fakeActors(H, M1, M2, AN);
  now = new Date('2026-12-26T03:00:00Z');
  months = new Map<string, EvaluationMonthRow>();
  rows = new Map<string, StoredRow>(); // khóa `${month}/${userId}`
  audits: AuditEntry[] = [];

  teams: TeamStore = { list: async () => TEAMS };
  templates: TemplateStore = {
    load: async (name) =>
      new Uint8Array(readFileSync(new URL(`../../../../../templates/${name}.xlsx`, import.meta.url))),
  };

  evaluations: EvaluationStore = {
    findMonth: async (month) => structuredClone(this.months.get(month) ?? null),
    lockMonth: async (month) => {
      if (!this.months.has(month))
        this.months.set(month, { month, submissions: {}, approved: null, approvedAt: null, approvedByName: null, version: 0 });
      return structuredClone(this.months.get(month)!);
    },
    listRows: async (month) =>
      [...this.rows].flatMap(([k, r]) => {
        if (!k.startsWith(`${month}/`)) return [];
        const u = this.people.find((p) => p.id === r.userId)!;
        return [{ ...structuredClone(r), employeeCode: u.employee_code, fullName: u.full_name, role: u.role as Role }];
      }),
    saveRow: async (month, row, expected) => {
      const key = `${month}/${row.userId}`;
      if ((this.rows.get(key)?.version ?? null) !== expected) return false;
      this.rows.set(key, { ...structuredClone(row), version: (expected ?? 0) + 1 });
      return true;
    },
    latestWork: async (month, ids) =>
      new Map(
        ids.flatMap((id) => {
          const teamId = this.people.find((p) => p.id === id)!.team_id;
          const work = [...this.rows]
            .filter(([k, r]) => r.userId === id && r.teamId === teamId && k.slice(0, 7) < month)
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([k, r]) => {
              const approved = this.months.get(k.slice(0, 7))?.approved;
              if (!approved) return r.work;
              return [approved.head, ...approved.teams.flatMap((t) => t.rows)].find((p) => p.userId === id)?.work;
            })
            .find(Boolean);
          return work ? [[id, work] as const] : [];
        }),
      ),
    setSubmission: async (month, teamId, s) => {
      this.months.get(month)!.submissions[teamId] = s;
    },
    setApproved: async (month, approved, actorId) => {
      Object.assign(this.months.get(month)!, {
        approved: structuredClone(approved),
        approvedAt: this.now.toISOString(),
        approvedByName: this.people.find((p) => p.id === actorId)!.full_name,
      });
    },
    bumpMonth: async (month) => {
      this.months.get(month)!.version++;
    },
  };

  uow: UnitOfWork = {
    transaction: async (fn) => {
      const before = structuredClone([this.months, this.rows, this.audits] as const);
      try {
        return await fn({
          users: { ...this.actors.users, listActive: async () => this.people },
          evaluations: this.evaluations,
          audit: { record: async (e: AuditEntry) => void this.audits.push(e) },
        } as unknown as Repos);
      } catch (e) {
        [this.months, this.rows, this.audits] = [before[0], before[1], before[2]];
        throw e;
      }
    },
  };

  put(n: number, teamId: string | null, patch: Partial<StoredRow> = {}, month = MONTH) {
    this.rows.set(`${month}/${uid(n)}`, {
      userId: uid(n),
      teamId,
      scores: FULL,
      surplus: false,
      excluded: false,
      work: '',
      version: 1,
      ...patch,
    });
  }
  row(n: number, month = MONTH) {
    return this.rows.get(`${month}/${uid(n)}`);
  }
  month(patch: Partial<EvaluationMonthRow> = {}) {
    this.months.set(MONTH, { month: MONTH, submissions: {}, approved: null, approvedAt: null, approvedByName: null, version: 1, ...patch });
  }
  sent(...teamIds: string[]) {
    return Object.fromEntries(teamIds.map((t) => [t, { by: uid(2), byName: 'Quản Lý', at: '2026-12-24T03:00:00.000Z' }]));
  }
  /** Cả hai team đủ điểm và đã gửi. */
  ready() {
    for (const n of [2, 4]) this.put(n, T1);
    for (const n of [3, 5]) this.put(n, T2);
    this.month({ submissions: this.sent(T1, T2), version: 5 });
  }
  /** Đổi vai trò, team của một người ở cả danh sách lẫn hàng bị khóa trong transaction. */
  move(n: number, role: Role, teamId: string | null) {
    const p = this.people.find((x) => x.id === uid(n))!;
    Object.assign(p, { role, team_id: teamId, team_name: teamId === T1 ? 'Team 1' : teamId ? 'Team 2' : null });
    const locked = this.actors.rows.get(uid(n));
    if (locked) Object.assign(locked, { role, team_id: teamId });
  }

  service() {
    return new EvaluationService({
      users: { listActive: async () => this.people },
      teams: this.teams,
      evaluations: this.evaluations,
      uow: this.uow,
      templates: this.templates,
      now: () => this.now,
    });
  }
}

/** Dòng gửi lên khi lưu. */
export const saved = (n: number, version: number | null, patch: object = {}) => ({
  userId: uid(n),
  version,
  scores: FULL,
  surplus: false,
  excluded: false,
  work: '',
  ...patch,
});

export const EMPTY = EMPTY_SCORES;
