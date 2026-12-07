import type { CurrentUser } from '@ts24-htkh/shared';
import { ForbiddenError } from '../../errors';
import { canTs24, type Ts24Action } from '../../policies/permissions';

const MSG: Record<Ts24Action, string> = {
  'ts24.use': 'Bạn không có quyền dùng TS24',
};

export const Ts24Policy = {
  assert(actor: CurrentUser, action: Ts24Action): void {
    if (!canTs24(actor, action)) throw new ForbiddenError(MSG[action]);
  },
};
