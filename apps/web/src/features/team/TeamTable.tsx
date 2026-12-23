'use client';

import { KENH_GROUPS, type KenhCounts, type Period, type Team, type TeamKpi, type TeamKpiRow } from '@ts24-htkh/shared';
import { useEffect, useState } from 'react';
import { LoadError } from '../../components/LoadError';
import { Avatar } from '../../components/Avatar';
import { ContentSkeleton } from '../../components/shell/PageSkeleton';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../accounts/labels';
import { fmtNumber } from '../../lib/format';
import { MemberPanel } from './MemberPanel';
import { TrendCard } from './TrendCard';

const groupSum = (byKenh: KenhCounts, kenh: readonly (keyof KenhCounts)[]) => kenh.reduce((s, k) => s + byKenh[k], 0);

/** Cột số của bảng thành viên; Tổng và Tiền đứng đầu để thấy được ở 375px. File Excel giữ thứ tự cột riêng. */
const NUM_COLS: { name: string; value: (r: TeamKpiRow) => number }[] = [
  { name: 'Tổng', value: (r) => r.total },
  { name: 'Tiền', value: (r) => r.money },
  ...KENH_GROUPS.map((g) => ({ name: g.name, value: (r: TeamKpiRow) => groupSum(r.byKenh, g.kenh) })),
  { name: 'Ngày có BC', value: (r) => r.days },
];
const NAME = 'Họ tên';

/** null = thứ tự API. Bằng nhau thì giữ thứ tự API (sort ổn định). */
function sortRows(rows: TeamKpiRow[], sort: { col: string; desc: boolean } | null): TeamKpiRow[] {
  if (!sort) return rows;
  const col = NUM_COLS.find((c) => c.name === sort.col);
  const cmp = (a: TeamKpiRow, b: TeamKpiRow) => (col ? col.value(a) - col.value(b) : a.fullName.localeCompare(b.fullName, 'vi'));
  return [...rows].sort((a, b) => (sort.desc ? cmp(b, a) : cmp(a, b)));
}

/**
 * Tab một team: 3 thẻ số, bảng thành viên, chi tiết người được bấm, xu hướng team. Chỉ xem.
 * `onTeam` báo team đã tải, hoặc null kèm câu lỗi; `hide` khi cha đã hiện một khối lỗi chung; đổi `reload` thì tải lại.
 */
export function TeamTable({
  teamId,
  range,
  hold = false,
  reload = 0,
  hide = false,
  onTeam,
}: {
  teamId: string;
  range: Period;
  hold?: boolean;
  reload?: number;
  hide?: boolean;
  onTeam?: (team: Team | null, error: string | null) => void;
}) {
  const [data, setData] = useState<TeamKpi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<{ col: string; desc: boolean } | null>(null);

  useEffect(() => {
    let stale = false;
    setError(null);
    setPicked(null);
    setLoading(true);
    apiClient.kpi
      .team(teamId, { from: range.start, to: range.end })
      .then(
        (d) => !stale && (setData(d), onTeam?.(d.team, null)),
        (e: unknown) => !stale && (setData(null), setError(errorMessage(e)), onTeam?.(null, errorMessage(e))),
      )
      .finally(() => !stale && setLoading(false));
    return () => {
      stale = true;
    };
    // onTeam (null = tải lỗi) chỉ gọi setState của cha, không đưa vào deps để không tải lại.
  }, [teamId, range, reloadKey, reload]);

  if (hide) return null;
  if (error) return <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  if (!data || hold) return loading || hold ? <ContentSkeleton cards={3} /> : null;
  const { rows, totals } = data;
  const allZero = rows.length > 0 && rows.every((r) => r.total === 0 && r.days === 0); // days đếm cả dòng gửi khi ở team khác
  // Cột mới: số giảm dần, tên tăng dần; bấm lại thì đảo chiều.
  const sortBy = (col: string) => setSort((s) => ({ col, desc: s?.col === col ? !s.desc : col !== NAME }));
  const closeMember = () => {
    document.getElementById(`member-${picked}`)?.focus();
    setPicked(null);
  };

  return (
    <section aria-busy={loading}>
      {loading && (
        <p className="visually-hidden" role="status">
          Đang tải…
        </p>
      )}
      {/* Kỳ mới chưa về: che số kỳ cũ, giữ chỗ để trang không nhảy. */}
      <div className={loading ? 'stale' : undefined} inert={loading} aria-hidden={loading || undefined}>
      {totals.total === 0 ? (
        <p className="muted">Kỳ này team chưa có báo cáo nào. Chọn kỳ khác để xem số liệu.</p>
      ) : (
      <div className="stat-row">
        <div className="stat">
          <span className="v">{fmtNumber(totals.total)}</span>
          <span className="l">Ticket</span>
        </div>
        <div className="stat">
          <span className="v">{fmtNumber(totals.money)} đ</span>
          <span className="l">Tiền KPI</span>
        </div>
        <div className="stat">
          <span className="v">
            {totals.active} / {rows.length}
          </span>
          <span className="l">Người có báo cáo</span>
        </div>
      </div>
      )}

      {!allZero && <h2 className="sec-title">Thành viên</h2>}
      {allZero ? null : rows.length === 0 ? (
        <p className="muted">Chưa có dữ liệu</p>
      ) : (
        <>
          <div className="scroll-x">
            <table className="team-table members" aria-label="Thành viên">
              <thead>
                <tr>
                  {[NAME, ...NUM_COLS.map((c) => c.name)].map((name) => {
                    const dir = sort?.col === name ? (sort.desc ? 'descending' : 'ascending') : undefined;
                    return (
                      <th key={name} scope="col" className={name === NAME ? 'name' : undefined} aria-sort={dir}>
                        <button type="button" onClick={() => sortBy(name)}>
                          {name}
                          <span className="arr" aria-hidden="true">
                            {dir && (sort!.desc ? '↓' : '↑')}
                          </span>
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {sortRows(rows, sort).map((r) => (
                  <tr key={r.userId} className={r.active ? undefined : 'off'}>
                    <th scope="row" className="name">
                      <div className="with-avatar">
                        <Avatar userId={r.userId} fullName={r.fullName} avatarKey={r.avatarKey} size={28} />
                        <div>
                          <button type="button" id={`member-${r.userId}`} aria-expanded={picked === r.userId} onClick={() => setPicked(r.userId)}>
                            {r.fullName}
                          </button>
                          {r.role === 'manager' && <span className="team-tag">Quản lý</span>}
                          {!r.active && <span className="team-tag">Không hoạt động</span>}
                        </div>
                      </div>
                    </th>
                    {NUM_COLS.map((c) => (
                      <td key={c.name} className="num">
                        {fmtNumber(c.value(r))}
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
                  <td className="num">{fmtNumber(totals.total)}</td>
                  <td className="num">{fmtNumber(totals.money)}</td>
                  {KENH_GROUPS.map((g) => (
                    <td key={g.name} className="num">
                      {fmtNumber(groupSum(totals.byKenh, g.kenh))}
                    </td>
                  ))}
                  <td className="num">—</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="muted">Bấm tên để xem các dòng KPI của người đó. Bấm tiêu đề cột để sắp xếp. &quot;Ngày có BC&quot; đếm cả dòng gửi khi ở team khác.</p>
          {picked && <MemberPanel teamId={teamId} userId={picked} range={range} onClose={closeMember} />}
        </>
      )}

      </div>

      <TrendCard team={teamId} title="Xu hướng" />
    </section>
  );
}
