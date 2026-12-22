'use client';

import { KENH_GROUPS, type KenhCounts, type Period, type Team, type TeamKpi } from '@ts24-htkh/shared';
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

/** Tab một team: 3 thẻ số, bảng thành viên, chi tiết người được bấm, xu hướng team. Chỉ xem. */
export function TeamTable({ teamId, range, onTeam }: { teamId: string; range: Period; onTeam?: (team: Team | null) => void }) {
  const [data, setData] = useState<TeamKpi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let stale = false;
    setError(null);
    setPicked(null);
    setLoading(true);
    apiClient.kpi
      .team(teamId, { from: range.start, to: range.end })
      .then(
        (d) => !stale && (setData(d), onTeam?.(d.team)),
        (e: unknown) => !stale && (setData(null), setError(errorMessage(e)), onTeam?.(null)),
      )
      .finally(() => !stale && setLoading(false));
    return () => {
      stale = true;
    };
    // onTeam (null = tải lỗi) chỉ gọi setState của cha, không đưa vào deps để không tải lại.
  }, [teamId, range, reloadKey]);

  if (error) return <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  if (!data) return loading ? <ContentSkeleton cards={3} /> : null;
  const { rows, totals } = data;
  const closeMember = () => {
    document.getElementById(`member-${picked}`)?.focus();
    setPicked(null);
  };

  return (
    <section aria-busy={loading}>
      {loading && (
        <p className="muted" role="status">
          Đang tải…
        </p>
      )}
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

      <h2 className="sec-title">Thành viên</h2>
      {rows.length === 0 ? (
        <p className="muted">Chưa có dữ liệu</p>
      ) : (
        <>
          <div className="scroll-x">
            <table className="team-table" aria-label="Thành viên">
              <thead>
                <tr>
                  <th className="name">Họ tên</th>
                  {KENH_GROUPS.map((g) => (
                    <th key={g.name}>{g.name}</th>
                  ))}
                  <th>Tổng</th>
                  <th>Tiền</th>
                  <th>Ngày có BC</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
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
                    {KENH_GROUPS.map((g) => (
                      <td key={g.name} className="num">
                        {fmtNumber(groupSum(r.byKenh, g.kenh))}
                      </td>
                    ))}
                    <td className="num">{fmtNumber(r.total)}</td>
                    <td className="num">{fmtNumber(r.money)}</td>
                    <td className="num">{r.days}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="name">
                    Tổng
                  </th>
                  {KENH_GROUPS.map((g) => (
                    <td key={g.name} className="num">
                      {fmtNumber(groupSum(totals.byKenh, g.kenh))}
                    </td>
                  ))}
                  <td className="num">{fmtNumber(totals.total)}</td>
                  <td className="num">{fmtNumber(totals.money)}</td>
                  <td className="num">—</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="muted">Bấm tên để xem các dòng KPI của người đó. &quot;Ngày có BC&quot; đếm cả dòng gửi khi ở team khác.</p>
          {picked && <MemberPanel teamId={teamId} userId={picked} range={range} onClose={closeMember} />}
        </>
      )}

      <TrendCard team={teamId} title="Xu hướng" />
    </section>
  );
}
