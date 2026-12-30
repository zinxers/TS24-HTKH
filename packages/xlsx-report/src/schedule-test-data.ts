// Dữ liệu dùng chung cho test lịch làm việc: 21 người, 3 team như mẫu T12 (1 TP, 3 PP, 17 NV).
import {
  addDays,
  buildSchedulePlan,
  type Holiday,
  type ScheduleMember,
  type SchedulePlan,
} from '@ts24-htkh/shared';
import type { ScheduleWorkbookData } from './schedule-sheet';

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const TEAMS = ['Thuế', 'BHXH', 'Hóa đơn'];
const SIZES = [5, 6, 6];

export const MEMBERS: ScheduleMember[] = [
  {
    userId: uid(1),
    name: 'Trưởng Phòng',
    role: 'head',
    teamId: null,
    teamName: null,
    teamOrder: 0,
  },
  ...TEAMS.flatMap((team, t) => [
    {
      userId: uid(10 * (t + 1)),
      name: `PP ${team}`,
      role: 'manager' as const,
      teamId: uid(900 + t),
      teamName: team,
      teamOrder: t + 1,
    },
    ...Array.from({ length: SIZES[t]! }, (_, i) => ({
      userId: uid(10 * (t + 1) + i + 1),
      name: `NV ${team} ${i + 1}`,
      role: 'staff' as const,
      teamId: uid(900 + t),
      teamName: team,
      teamOrder: t + 1,
    })),
  ]),
];

export function workbookData(
  month: string,
  prev: SchedulePlan | null,
  holidays: Holiday[] = [],
): ScheduleWorkbookData {
  const plan = buildSchedulePlan(
    month,
    MEMBERS,
    prev,
    holidays.map((h) => h.day),
  );
  const lastFri = prev?.weeks.at(-1);
  const last = lastFri ? addDays(lastFri, 1) : undefined;
  return {
    plan,
    prevLastSat: Object.fromEntries(
      (prev?.people ?? []).map((p) => [p.userId, p.weeks.at(-1)!.sat]),
    ),
    prevLastSatLabel: last
      ? `T7 T${Number(last.slice(5, 7))} (${last.slice(8, 10)}/${last.slice(5, 7)})`
      : null,
    planned: plan.people.map((p) => p.weeks.map((w) => (w.sat ? 3 : null))),
    holidays,
  };
}
