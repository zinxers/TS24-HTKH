import type { CurrentUser } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { ForbiddenError } from '../../errors';
import { SchedulePolicy } from './schedule.policy';

const user = (role: CurrentUser['role']): CurrentUser => ({
  id: role,
  email: `${role}@example.com`,
  fullName: role,
  role,
  teamId: role === 'head' ? null : 't',
  avatarKey: null,
});

describe('SchedulePolicy', () => {
  it('Trưởng phòng được cả 3', () => {
    for (const a of ['schedule.view', 'schedule.view_draft', 'schedule.edit'] as const) {
      expect(() => SchedulePolicy.assert(user('head'), a)).not.toThrow();
    }
  });

  it.each(['manager', 'staff'] as const)('%s chỉ được xem bản công bố', (role) => {
    expect(() => SchedulePolicy.assert(user(role), 'schedule.view')).not.toThrow();
    expect(() => SchedulePolicy.assert(user(role), 'schedule.view_draft')).toThrow(
      new ForbiddenError('Chỉ Trưởng phòng được xem bản nháp'),
    );
    expect(() => SchedulePolicy.assert(user(role), 'schedule.edit')).toThrow(
      new ForbiddenError('Chỉ Trưởng phòng được sửa lịch'),
    );
  });
});
