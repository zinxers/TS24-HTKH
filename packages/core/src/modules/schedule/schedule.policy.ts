import type { CurrentUser } from '@ts24-htkh/shared';
import { ForbiddenError } from '../../errors';
import { canSchedule, type ScheduleAction } from '../../policies/permissions';

const MSG: Record<ScheduleAction, string> = {
  'schedule.view': 'Bạn không có quyền xem lịch làm việc',
  'schedule.view_draft': 'Chỉ Trưởng phòng được xem bản nháp',
  'schedule.edit': 'Chỉ Trưởng phòng được sửa lịch',
};

export const SchedulePolicy = {
  assert(actor: CurrentUser, action: ScheduleAction): void {
    if (!canSchedule(actor, action)) throw new ForbiddenError(MSG[action]);
  },
};
