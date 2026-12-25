import { PHAN_LOAI, type PhanLoaiCounts, type Team, type TeamKpiRow } from '@ts24-htkh/shared';
import { useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { fmtNumber } from '../../lib/format';
import { SortHead, sortRows, type Sort, type SortCol } from './sortable';

export type PhanLoaiRow = Pick<TeamKpiRow, 'userId' | 'fullName' | 'avatarKey' | 'active' | 'byPhanLoai' | 'total'> & {
  team?: Team | null;
};

const TITLE = 'Ticket theo phân loại';
const teamName = (r: PhanLoaiRow) => r.team?.shortName ?? 'Không thuộc team';

const NAME_COL: SortCol<PhanLoaiRow> = { name: 'Họ tên', value: (r) => r.fullName, text: true };
const TEAM_COL: SortCol<PhanLoaiRow> = { name: 'Team', value: teamName, text: true };
/** Tổng đứng đầu các cột số để thấy được ở 375px. */
const NUM_COLS: SortCol<PhanLoaiRow>[] = [
  { name: 'Tổng', value: (r) => r.total },
  ...PHAN_LOAI.map((p) => ({ name: p, value: (r: PhanLoaiRow) => r.byPhanLoai[p] })),
];

/** Số ticket theo phân loại, mỗi người một hàng; không ai có ticket thì không hiện gì. */
export function PhanLoaiTable({
  rows,
  totals,
  showTeam = false,
}: {
  rows: PhanLoaiRow[];
  totals: { byPhanLoai: PhanLoaiCounts; total: number };
  showTeam?: boolean;
}) {
  const [sort, setSort] = useState<Sort>(null);
  if (totals.total === 0) return null;
  const cols = [NAME_COL, ...(showTeam ? [TEAM_COL] : []), ...NUM_COLS];

  return (
    <>
      <h2 className="sec-title">{TITLE}</h2>
      <div className="scroll-x">
        <table className="team-table narrow phan-loai" aria-label={TITLE}>
          <thead>
            <SortHead cols={cols} sort={sort} onSort={setSort} />
          </thead>
          <tbody>
            {sortRows(rows, cols, sort).map((r) => (
              <tr key={r.userId} className={r.active ? undefined : 'off'}>
                <th scope="row" className="name">
                  <div className="with-avatar">
                    <Avatar userId={r.userId} fullName={r.fullName} avatarKey={r.avatarKey} size={28} />
                    <div>
                      <span className="who">{r.fullName}</span>
                      {!r.active && <span className="team-tag">Không hoạt động</span>}
                    </div>
                  </div>
                </th>
                {showTeam && (
                  <td className="txt" title={r.team?.name}>
                    {teamName(r)}
                  </td>
                )}
                <td className="num">{fmtNumber(r.total)}</td>
                {PHAN_LOAI.map((p) => (
                  <td key={p} className="num">
                    {fmtNumber(r.byPhanLoai[p])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="name">
                Tổng
              </th>
              {showTeam && <td />}
              <td className="num">{fmtNumber(totals.total)}</td>
              {PHAN_LOAI.map((p) => (
                <td key={p} className="num">
                  {fmtNumber(totals.byPhanLoai[p])}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
