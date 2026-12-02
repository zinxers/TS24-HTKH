// 21 người theo cơ cấu file mẫu tháng 12.2026 (1 TP, 3 PP, 17 NV), tên giả. Chỉ dùng trong test, không export ở index.ts.
import type { ScheduleMember } from './build';

const uid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const TEAMS = [
  { id: uid(901), name: 'Thuế, Kế toán & HTQL', order: 1 },
  { id: uid(902), name: 'BHXH & Quản lý nhân sự', order: 2 },
  { id: uid(903), name: 'Hóa đơn ĐT, Hải quan & CĐS', order: 3 },
] as const;

const ROWS: [name: string, role: 'head' | 'manager' | 'staff', team: number | null][] = [
  ['Trưởng Phòng Mẫu', 'head', null],
  ['Quản Lý Team 1', 'manager', 0],
  ['Nhân Viên 1E', 'staff', 0],
  ['Nhân Viên 1A', 'staff', 0],
  ['Nhân Viên 1B', 'staff', 0],
  ['Nhân Viên 1C', 'staff', 0],
  ['Nhân Viên 1D', 'staff', 0],
  ['Quản Lý Team 2', 'manager', 1],
  ['Nhân Viên 2F', 'staff', 1],
  ['Nhân Viên 2C', 'staff', 1],
  ['Nhân Viên 2A', 'staff', 1],
  ['Nhân Viên 2E', 'staff', 1],
  ['Nhân Viên 2B', 'staff', 1],
  ['Nhân Viên 2D', 'staff', 1],
  ['Quản Lý Team 3', 'manager', 2],
  ['Nhân Viên 3E', 'staff', 2],
  ['Nhân Viên 3B', 'staff', 2],
  ['Nhân Viên 3C', 'staff', 2],
  ['Nhân Viên 3A', 'staff', 2],
  ['Nhân Viên 3D', 'staff', 2],
  ['Nhân Viên 3F', 'staff', 2],
];

export const fixtureUid = uid;
export const FIXTURE_TEAMS = TEAMS;

export const T12: ScheduleMember[] = ROWS.map(([name, role, team], i) => {
  const t = team === null ? null : TEAMS[team]!;
  return {
    userId: uid(i + 1),
    name,
    role,
    teamId: t?.id ?? null,
    teamName: t?.name ?? null,
    teamOrder: t?.order ?? 0,
  };
});
