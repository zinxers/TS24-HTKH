import type { UserListRow } from '@ts24-htkh/db';
import { PHAN_LOAI, type DeptPersonRow, type PhanLoai, type PhanLoaiCounts, type Team, type TeamKpiRow } from '@ts24-htkh/shared';

export const zeroPhanLoai = () => Object.fromEntries(PHAN_LOAI.map((p) => [p, 0])) as PhanLoaiCounts;

/** Mỗi người của phòng một hàng, cộng ticket ở mọi team và ticket không thuộc team. */
export function deptPeople({
  tables,
  noTeamCells,
  noTeamNames,
  users,
}: {
  /** Theo sort_order. */
  tables: { team: Team; rows: TeamKpiRow[] }[];
  noTeamCells: { userId: string; phanLoai: string; count: number }[];
  noTeamNames: { userId: string; fullName: string }[];
  /** Mọi tài khoản chưa xóa. */
  users: Pick<UserListRow, 'id' | 'full_name' | 'team_id' | 'status' | 'avatar_key'>[];
}): DeptPersonRow[] {
  const ids = new Set([...tables.flatMap((t) => t.rows.map((r) => r.userId)), ...noTeamCells.map((c) => c.userId)]);
  const people = [...ids].map((userId): DeptPersonRow => {
    const u = users.find((x) => x.id === userId);
    const lines = tables.flatMap(({ team, rows }) => rows.filter((r) => r.userId === userId).map((row) => ({ team, row })));
    const first = lines.find((l) => l.row.total > 0);
    const byPhanLoai = zeroPhanLoai();
    for (const { row } of lines) for (const p of PHAN_LOAI) byPhanLoai[p] += row.byPhanLoai[p];
    for (const c of noTeamCells) if (c.userId === userId) byPhanLoai[c.phanLoai as PhanLoai] += c.count;
    return {
      userId,
      fullName: u?.full_name ?? first?.row.fullName ?? noTeamNames.find((n) => n.userId === userId)?.fullName ?? '',
      avatarKey: u?.avatar_key ?? null,
      active: u?.status === 'active',
      team: (u ? tables.find((t) => t.team.id === u.team_id)?.team : first?.team) ?? null,
      byPhanLoai,
      total: PHAN_LOAI.reduce((n, p) => n + byPhanLoai[p], 0),
    };
  });
  return people.sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi') || a.userId.localeCompare(b.userId));
}
