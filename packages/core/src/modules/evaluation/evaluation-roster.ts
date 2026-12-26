import type { EvaluationScoreRow, TeamRow, UserListRow } from '@ts24-htkh/db';
import { EMPTY_SCORES, type EvaluationRow, type EvaluationView, type Role } from '@ts24-htkh/shared';

export interface Roster {
  head: EvaluationRow;
  /** Mọi team theo thứ tự, kể cả team không có ai. */
  teams: { id: string; name: string; rows: EvaluationRow[] }[];
  /** Người Trưởng phòng thêm được: đang hoạt động, thuộc team đã chốt, chưa có dòng của tháng. */
  candidates: EvaluationView['candidates'];
  /** Trưởng phòng hiện tại đang có dòng ở team và tháng chưa có dòng Trưởng phòng. */
  convertHead: boolean;
}

export interface RosterInput {
  users: UserListRow[];
  teams: TeamRow[];
  rows: EvaluationScoreRow[];
  /** Team không tự thêm người nữa: đã gửi, hoặc mọi team khi tháng đã duyệt. */
  closedTeamIds: string[];
  previousWork: Map<string, string>;
}

const byName = (a: { fullName: string }, b: { fullName: string }) => a.fullName.localeCompare(b.fullName, 'vi');
const byRoleThenName = (a: EvaluationRow, b: EvaluationRow) =>
  Number(a.role === 'staff') - Number(b.role === 'staff') || byName(a, b);

const fromRow = (r: EvaluationScoreRow): EvaluationRow => ({
  userId: r.userId,
  employeeCode: r.employeeCode,
  fullName: r.fullName,
  role: r.role,
  scores: r.scores,
  surplus: r.surplus,
  excluded: r.excluded,
  work: r.work,
  version: r.version,
});

/** Chia người vào bảng của tháng theo mục "Danh sách người" của spec. Ai đã có dòng thì ở lại team ghi trên dòng. */
export function buildRoster({ users, teams, rows, closedTeamIds, previousWork }: RosterInput): Roster {
  const hasRow = new Set(rows.map((r) => r.userId));
  const fresh = (u: UserListRow): EvaluationRow => ({
    userId: u.id,
    employeeCode: u.employee_code,
    fullName: u.full_name,
    role: u.role as Role,
    scores: EMPTY_SCORES,
    surplus: false,
    excluded: false,
    work: previousWork.get(u.id) ?? '',
    version: null,
  });

  const current = users.find((u) => u.role === 'head')!; // DB bảo đảm đúng một Trưởng phòng
  const deptRow = rows.find((r) => r.teamId === null);
  const converted = deptRow ? undefined : rows.find((r) => r.userId === current.id);
  const head = deptRow
    ? fromRow(deptRow)
    : converted
      ? { ...fromRow(converted), scores: EMPTY_SCORES, surplus: false, excluded: false }
      : fresh(current);

  const waiting = users.filter((u) => u.status === 'active' && u.role !== 'head' && !hasRow.has(u.id));
  return {
    head,
    convertHead: converted !== undefined,
    teams: teams.map((t) => ({
      id: t.id,
      name: t.name,
      rows: [
        ...rows.filter((r) => r.teamId === t.id && r !== converted).map(fromRow),
        ...(closedTeamIds.includes(t.id) ? [] : waiting.filter((u) => u.team_id === t.id).map(fresh)),
      ].sort(byRoleThenName),
    })),
    candidates: waiting
      .filter((u) => u.team_id !== null && closedTeamIds.includes(u.team_id))
      .map((u) => ({ userId: u.id, fullName: u.full_name, teamId: u.team_id!, teamName: u.team_name ?? '' }))
      .sort(byName),
  };
}
