import type { CurrentUser } from '@ts24-htkh/shared';
import { ForbiddenError } from '../../errors';
import { canAvatar, type AvatarAction } from '../../policies/permissions';
import { MSG_FORBIDDEN } from '../accounts/account.policy';

export const AvatarPolicy = {
  assert(actor: CurrentUser, action: AvatarAction, targetId: string): void {
    if (!canAvatar(actor, action, targetId)) throw new ForbiddenError(MSG_FORBIDDEN);
  },
};
