import { type ApprovedEvaluation, type ApprovedRow, type EvaluationRow, isComplete } from '@ts24-htkh/shared';
import { ValidationError } from '../../errors';
import { type MonthState, unsentTeams } from './evaluation-view';

/** Người được đánh giá phải đủ 8 điểm. */
export function assertScored(rows: EvaluationRow[]): void {
  const missing = rows.filter((r) => !r.excluded && !isComplete(r.scores)).map((r) => r.fullName);
  if (missing.length) throw new ValidationError(`Chưa đủ điểm: ${missing.join(', ')}`);
}

export function assertApprovable(state: MonthState): void {
  const unsent = unsentTeams(state).map((t) => t.name);
  if (unsent.length) throw new ValidationError(`Chưa gửi: ${unsent.join(', ')}`);
  const rows = state.roster.teams.flatMap((t) => t.rows);
  if (!rows.some((r) => !r.excluded)) throw new ValidationError('Không có ai được đánh giá');
  assertScored(rows);
}

/**
 * Ảnh chụp bản duyệt. Duyệt lại giữ họ tên, chức vụ, tên team của lần duyệt trước: file một tháng cũ không đổi
 * theo tài khoản hiện tại. Mã NV lấy mới nhất, vì thường được nhập bổ sung sau.
 */
export function snapshot({ month, row, roster }: MonthState): ApprovedEvaluation {
  const before = row?.approved;
  const old = new Map(
    before ? [before.head, ...before.teams.flatMap((t) => t.rows)].map((r) => [r.userId, r] as const) : [],
  );
  const freeze = (current: EvaluationRow): ApprovedRow => {
    const r: ApprovedRow & { version?: number | null } = { ...current };
    delete r.version;
    const o = old.get(r.userId);
    return o ? { ...r, fullName: o.fullName, role: o.role, employeeCode: r.employeeCode ?? o.employeeCode } : r;
  };
  return {
    month,
    head: freeze(roster.head),
    teams: roster.teams.map((t) => ({
      id: t.id,
      name: before?.teams.find((b) => b.id === t.id)?.name ?? t.name,
      rows: t.rows.map(freeze),
    })),
  };
}
