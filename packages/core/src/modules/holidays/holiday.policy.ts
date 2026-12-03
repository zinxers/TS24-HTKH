import type { CurrentUser } from '@ts24-htkh/shared';
import { ForbiddenError } from '../../errors';
import { canHoliday, type HolidayAction } from '../../policies/permissions';

const MSG: Record<HolidayAction, string> = {
  'holiday.view': 'Bạn không có quyền xem ngày nghỉ',
  'holiday.edit': 'Chỉ Trưởng phòng được đổi ngày nghỉ',
};

export const HolidayPolicy = {
  assert(actor: CurrentUser, action: HolidayAction): void {
    if (!canHoliday(actor, action)) throw new ForbiddenError(MSG[action]);
  },
};
