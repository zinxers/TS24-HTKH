import type { CurrentUser, EvaluationRow, EvaluationTeam, EvaluationView, Role, Scores } from '@ts24-htkh/shared';
import { SCORE_KEYS } from '@ts24-htkh/shared';

/** Dữ liệu giả dùng chung cho test đánh giá nhân viên. */
export const S = (...v: (number | null)[]): Scores => Object.fromEntries(SCORE_KEYS.map((k, i) => [k, v[i] ?? null])) as Scores;
/** Tổng 84: loại B. */
export const FULL = S(16, 16, 14, 8, 8, 9, 8, 5);

export const row = (id: string, fullName: string, role: Role = 'staff', over: Partial<EvaluationRow> = {}): EvaluationRow => ({
  userId: id,
  employeeCode: `NV-${id}`,
  fullName,
  role,
  scores: FULL,
  surplus: false,
  excluded: false,
  work: '',
  version: 1,
  ...over,
});
export const team = (id: string, name: string, rows: EvaluationRow[], over: Partial<EvaluationTeam> = {}): EvaluationTeam => ({
  id,
  name,
  submitted: null,
  editable: true,
  rows,
  ...over,
});
export const SENT = { byName: 'Quản Lý', at: '2026-12-24T03:00:00.000Z' };

const base = { month: '2026-12', version: 5, candidates: [], approvedAt: null, approvedByName: null };
/** Quản Lý Một, team Thuế: chính mình và An. */
export const managerView = (over: Partial<EvaluationView> = {}): EvaluationView => ({
  ...base,
  status: 'scoring',
  head: null,
  teams: [team('t1', 'Thuế', [row('m', 'Quản Lý Một', 'manager'), row('a', 'An')])],
  ...over,
});
/** Cả phòng, hai team đã gửi. */
export const headView = (over: Partial<EvaluationView> = {}): EvaluationView => ({
  ...base,
  status: 'ready',
  head: row('h', 'Trưởng Phòng', 'head', { scores: S(), version: null }),
  teams: [
    team('t1', 'Thuế', [row('m', 'Quản Lý Một', 'manager'), row('a', 'An')], { submitted: SENT }),
    team('t2', 'Hóa đơn', [row('b', 'Bình', 'staff', { scores: S(20, 20, 15, 10, 10, 10, 10, 5) })], { submitted: SENT }),
  ],
  ...over,
});

export const user = (id: string, role: Role): CurrentUser => ({
  id,
  email: `${id}@example.com`,
  fullName: id,
  role,
  teamId: role === 'head' ? null : 't1',
  avatarKey: null,
});
