import type { EvaluationMonthRow } from '@ts24-htkh/db';
import type { ApprovedEvaluation, ApprovedRow, CurrentUser, EvaluationStatus, EvaluationView, YearMonth } from '@ts24-htkh/shared';
import { isDeepStrictEqual } from 'node:util';
import type { Roster } from './evaluation-roster';

/** Dữ liệu một tháng đọc từ kho, đã chia người. */
export interface MonthState {
  month: YearMonth;
  /** null = tháng chưa có dòng. */
  row: EvaluationMonthRow | null;
  roster: Roster;
}

/** Team có người mà chưa gửi. */
export const unsentTeams = ({ row, roster }: MonthState) =>
  roster.teams.filter((t) => t.rows.length > 0 && !row?.submissions[t.id]);

const people = (d: Pick<ApprovedEvaluation, 'head' | 'teams'>): ApprovedRow[] => [d.head, ...d.teams.flatMap((t) => t.rows)];

/** Chỉ so thứ người chấm nhập; họ tên, chức vụ, Mã NV đổi không tính là thay đổi. */
const content = (d: Pick<ApprovedEvaluation, 'head' | 'teams'>) =>
  Object.fromEntries(people(d).map((p) => [p.userId, [p.scores, p.surplus, p.excluded, p.work]]));

function statusOf(state: MonthState): EvaluationStatus {
  const approved = state.row?.approved;
  if (approved) return isDeepStrictEqual(content(approved), content(state.roster)) ? 'approved' : 'changed';
  return state.roster.teams.some((t) => t.rows.length) && !unsentTeams(state).length ? 'ready' : 'scoring';
}

/** Quản lý chỉ thấy team mình; tháng đã duyệt thì thấy bản đã duyệt, không thấy chỗ Trưởng phòng đang sửa. */
export function toView(actor: CurrentUser, state: MonthState): EvaluationView {
  const { row, roster, month } = state;
  const submitted = (teamId: string) => {
    const s = row?.submissions[teamId];
    return s ? { byName: s.byName, at: s.at } : null;
  };
  const base = {
    month,
    version: row?.version ?? 0,
    approvedAt: row?.approvedAt ?? null,
    approvedByName: row?.approvedByName ?? null,
  };
  if (actor.role === 'head') {
    return {
      ...base,
      status: statusOf(state),
      teams: roster.teams.map((t) => ({ ...t, submitted: submitted(t.id), editable: true })),
      head: roster.head,
      candidates: roster.candidates,
    };
  }
  const approved = row?.approved;
  return {
    ...base,
    status: approved ? 'approved' : statusOf(state),
    teams: roster.teams
      .filter((t) => t.id === actor.teamId)
      .map((t) => ({
        ...t,
        rows: approved
          ? (approved.teams.find((a) => a.id === t.id)?.rows ?? []).map((r) => ({ ...r, version: null }))
          : t.rows,
        submitted: submitted(t.id),
        editable: isTeamOpen(row, t.id),
      })),
    head: null,
    candidates: [],
  };
}

/** Quản lý còn sửa được team: chưa gửi và tháng chưa duyệt. */
export const isTeamOpen = (row: EvaluationMonthRow | null, teamId: string): boolean =>
  !row?.submissions[teamId] && !row?.approved;
