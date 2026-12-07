import { isoDate, type CurrentUser, type SchedulePlan, type ScheduleView } from '@ts24-htkh/shared';
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, vi, type MockInstance } from 'vitest';
import { apiClient } from '../../lib/api-client';

/** Dữ liệu và mock dùng chung cho các test ScheduleScreen. */
export const user = (id: string, role: CurrentUser['role']): CurrentUser => ({
  id,
  email: `${id}@example.com`,
  fullName: id,
  role,
  teamId: null,
  avatarKey: null,
});
export const HEAD = user('h', 'head');
export const STAFF = user('s', 'staff');
export const MANAGER = user('m', 'manager');

/** Tuần 04/12/2026 (không cao điểm); Nhân Viên Một làm T7 nhưng chưa OFF chiều → 1 cảnh báo lệch 40h. */
export const plan = (): SchedulePlan => ({
  month: '2026-12',
  weeks: [isoDate('2026-12-04')],
  people: [
    {
      userId: 'h',
      name: 'Trưởng Phòng',
      role: 'head',
      teamId: null,
      teamName: null,
      weeks: [{ sat: true, pm: 0 }],
    },
    {
      userId: 'm',
      name: 'Quản Lý',
      role: 'manager',
      teamId: 't',
      teamName: 'Thuế',
      weeks: [{ sat: true, pm: 1 }],
    },
    {
      userId: 'v',
      name: 'Nhân Viên Một',
      role: 'staff',
      teamId: 't',
      teamName: 'Thuế',
      weeks: [{ sat: true, pm: null }],
    },
  ],
});
export const view = (over: Partial<ScheduleView> = {}): ScheduleView => ({
  month: '2026-12',
  status: 'draft',
  published: null,
  draft: plan(),
  version: 3,
  publishedAt: null,
  publishedByName: null,
  holidays: [],
  ...over,
});
export const dialog = () => screen.getAllByRole('dialog').at(-1)!;
export let get: MockInstance<typeof apiClient.schedule.get>;

/** Gọi ở đầu mỗi file test: dựng mock API trước mỗi test. */
export function useScheduleMocks() {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T03:00:00Z'));
    get = vi.spyOn(apiClient.schedule, 'get').mockResolvedValue(view());
    vi.spyOn(apiClient.schedule, 'myWeek').mockResolvedValue(null);
    vi.spyOn(apiClient.holidays, 'list').mockResolvedValue([]);
  });
  afterEach(() => vi.useRealTimers());
}
