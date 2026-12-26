import type { CurrentUser, ReportScope, Role } from '@ts24-htkh/shared';

export type AccountAction =
  | 'account.list'
  | 'account.create'
  | 'account.update'
  | 'account.lock'
  | 'account.unlock'
  | 'account.delete'
  | 'account.set_password'
  | 'account.transfer_head'
  | 'profile.update'
  | 'profile.change_password';

export interface AccountTarget {
  id: string;
  role: Role;
  teamId: string | null;
}

/** Giá trị mới gửi lên (create: vai trò, team của tài khoản mới; update: trường muốn đổi). */
export interface AccountChange {
  role?: Role;
  teamId?: string | null;
}

/** Quản lý chỉ tác động Nhân Viên team mình. */
const isOwnStaff = (actor: CurrentUser, target: AccountTarget) =>
  actor.role === 'manager' && target.role === 'staff' && target.teamId === actor.teamId;

/** Phạm vi xem: Trưởng phòng thấy hết; người khác thấy chính mình, Quản lý thêm Nhân Viên team mình. */
export function canSee(actor: CurrentUser, target: AccountTarget): boolean {
  return actor.role === 'head' || target.id === actor.id || isOwnStaff(actor, target);
}

/** Ma trận quyền theo bảng Quyền của spec Mốc 3. Hàm thuần: chỉ trả lời có/không. */
export function can(
  actor: CurrentUser,
  action: AccountAction,
  target?: AccountTarget,
  change: AccountChange = {},
): boolean {
  switch (action) {
    case 'profile.update':
      return actor.role === 'head';
    case 'profile.change_password':
      return target?.id === actor.id;
    case 'account.list':
      return actor.role !== 'staff';
    case 'account.transfer_head':
      return actor.role === 'head';
    case 'account.create':
      if (change.role === 'head') return false;
      if (actor.role === 'head') return true;
      return actor.role === 'manager' && change.role === 'staff' && change.teamId === actor.teamId;
    default:
      break;
  }
  if (!target) return false;

  if (action === 'account.update') {
    const roleChanged = change.role !== undefined && change.role !== target.role;
    const teamChanged = change.teamId !== undefined && change.teamId !== target.teamId;
    if (change.role === 'head' && roleChanged) return false;
    // Chỉ Trưởng phòng sửa tài khoản (họ tên, vai trò, team); Quản lý, Nhân viên không đổi tên ai.
    return actor.role === 'head' && (target.id !== actor.id || (!roleChanged && !teamChanged));
  }

  // lock, unlock, delete, set_password: không ai tác động chính mình hay Trưởng phòng.
  if (target.id === actor.id || target.role === 'head') return false;
  return actor.role === 'head' || isOwnStaff(actor, target);
}

export type KpiAction = 'kpi.submit' | 'rate.set';

/** Mọi tài khoản đang hoạt động gửi được KPI; chỉ Trưởng phòng đổi đơn giá. */
export function canKpi(actor: CurrentUser, action: KpiAction): boolean {
  return action === 'kpi.submit' || actor.role === 'head';
}

export type TeamKpiAction = 'team.kpi.view' | 'dept.kpi.view';

/** Trưởng phòng xem mọi team và tổng quan phòng; Quản lý chỉ xem team mình; Nhân viên không xem. */
export function canTeamKpi(actor: CurrentUser, action: TeamKpiAction, teamId?: string): boolean {
  if (actor.role === 'head') return true;
  return action === 'team.kpi.view' && actor.role === 'manager' && actor.teamId !== null && actor.teamId === teamId;
}

export type ReportAction = 'report.view' | 'report.note.edit';

/** `scope` = 'dept' hoặc teamId. Trưởng phòng mọi phạm vi; Quản lý chỉ team mình; Nhân viên không. */
export function canReport(actor: CurrentUser, _action: ReportAction, scope: ReportScope): boolean {
  if (actor.role === 'head') return true;
  return actor.role === 'manager' && actor.teamId !== null && actor.teamId === scope;
}

/** Đối soát KPI: chỉ Trưởng phòng. */
export function canReconcile(actor: CurrentUser): boolean {
  return actor.role === 'head';
}

export type AvatarAction = 'avatar.set' | 'avatar.view';

/** Chỉ đặt, gỡ ảnh của mình (kể cả Trưởng phòng); mọi tài khoản đang hoạt động xem được ảnh của nhau. */
export function canAvatar(actor: CurrentUser, action: AvatarAction, targetId: string): boolean {
  return action === 'avatar.view' || actor.id === targetId;
}

export type ScheduleAction = 'schedule.view' | 'schedule.view_draft' | 'schedule.edit';

/** Lịch làm việc: mọi tài khoản xem bản công bố; chỉ Trưởng phòng xem nháp và sửa. */
export function canSchedule(actor: CurrentUser, action: ScheduleAction): boolean {
  return action === 'schedule.view' || actor.role === 'head';
}

export type HolidayAction = 'holiday.view' | 'holiday.edit';

/** Ngày lễ: mọi tài khoản xem; chỉ Trưởng phòng thêm, bỏ. */
export function canHoliday(actor: CurrentUser, action: HolidayAction): boolean {
  return action === 'holiday.view' || actor.role === 'head';
}

export type Ts24Action = 'ts24.use';

/** TS24: mọi tài khoản dùng bằng tài khoản Odoo của chính mình (requireUser đã chặn tài khoản khóa). */
export function canTs24(actor: CurrentUser, action: Ts24Action): boolean {
  return action === 'ts24.use' && Boolean(actor.id);
}

export type EvaluationAction = 'evaluation.view' | 'evaluation.score' | 'evaluation.approve' | 'evaluation.export';

/**
 * Đánh giá nhân viên. `scope` = teamId, hoặc 'dept' cho dòng Trưởng phòng, duyệt, xuất.
 * Trưởng phòng mọi việc; Quản lý chỉ xem và chấm team mình; Nhân viên không.
 */
export function canEvaluate(actor: CurrentUser, action: EvaluationAction, scope: string): boolean {
  if (actor.role === 'head') return true;
  const own = actor.role === 'manager' && actor.teamId !== null && actor.teamId === scope;
  return own && (action === 'evaluation.view' || action === 'evaluation.score');
}
