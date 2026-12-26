import type { CurrentUser } from '@ts24-htkh/shared';
import { ForbiddenError } from '../../errors';
import { canEvaluate, type EvaluationAction } from '../../policies/permissions';

const MSG: Record<EvaluationAction, string> = {
  'evaluation.view': 'Bạn không có quyền xem đánh giá nhân viên',
  'evaluation.score': 'Bạn chỉ chấm được team mình',
  'evaluation.approve': 'Chỉ Trưởng phòng được duyệt',
  'evaluation.export': 'Chỉ Trưởng phòng được tải file',
};

/** Phạm vi rộng nhất của người dùng: cả phòng, hoặc team mình. */
export const ownScope = (actor: CurrentUser): string => (actor.role === 'head' ? 'dept' : (actor.teamId ?? ''));

export const EvaluationPolicy = {
  assert(actor: CurrentUser, action: EvaluationAction, scope: string): void {
    if (!canEvaluate(actor, action, scope)) throw new ForbiddenError(MSG[action]);
  },
};
