'use client';

import { toVnDate, type DeptLine, type DeptOverview, type Period } from '@ts24-htkh/shared';
import { useEffect, useState } from 'react';
import { LoadError } from '../../components/LoadError';
import { ContentSkeleton } from '../../components/shell/PageSkeleton';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../accounts/labels';
import { fmtDate, fmtNumber } from '../../lib/format';
import { PhanLoaiTable } from './PhanLoaiTable';
import { TrendCard } from './TrendCard';

const pct = (change: number | null) => {
  if (change === null) return { text: '—', cls: 'num' };
  if (change > 0) return { text: `+${change}%`, cls: 'num team-up' };
  if (change < 0) return { text: `−${-change}%`, cls: 'num team-down' };
  return { text: '0%', cls: 'num' };
};

function LineCells({ l }: { l: DeptLine }) {
  const c = pct(l.change);
  return (
    <>
      <td className="num">{fmtNumber(l.total)}</td>
      <td className="num">{fmtNumber(l.prevTotal)}</td>
      <td className={c.cls}>{c.text}</td>
      <td className="num">{fmtNumber(l.money)}</td>
      <td className="num">
        {l.active} / {l.people}
      </td>
    </>
  );
}

/** Tab "Tổng quan phòng" (chỉ Trưởng phòng): tổng phòng, theo team so kỳ trước, nhóm kênh × team, xu hướng cả phòng. */
export function DeptOverviewPanel({ range }: { range: Period }) {
  const [data, setData] = useState<DeptOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let stale = false;
    setError(null);
    setLoading(true);
    apiClient.kpi
      .overview({ from: range.start, to: range.end })
      .then(
        (d) => !stale && setData(d),
        (e: unknown) => !stale && (setData(null), setError(errorMessage(e))),
      )
      .finally(() => !stale && setLoading(false));
    return () => {
      stale = true;
    };
  }, [range, reloadKey]);

  if (error) return <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  if (!data) return loading ? <ContentSkeleton cards={3} /> : null;
  const { teams, noTeam, totals, people, groups, prev } = data;
  const today = toVnDate(new Date());

  return (
    <section aria-busy={loading}>
      {loading && (
        <p className="visually-hidden" role="status">
          Đang tải…
        </p>
      )}
      {/* Kỳ mới chưa về: che số kỳ cũ, giữ chỗ để trang không nhảy. */}
      <div className={loading ? 'stale' : undefined} inert={loading} aria-hidden={loading || undefined}>
      <div className="stat-row">
        <div className="stat">
          <span className="v">{fmtNumber(totals.total)}</span>
          <span className="l">Ticket cả phòng</span>
        </div>
        <div className="stat">
          <span className="v">{fmtNumber(totals.money)} đ</span>
          <span className="l">Tiền KPI</span>
        </div>
        <div className="stat">
          <span className="v">
            {totals.active} / {totals.people}
          </span>
          <span className="l">Người có báo cáo</span>
        </div>
      </div>

      <h2 className="sec-title">
        Theo team <span className="muted">so với {fmtDate(prev.from)} – {fmtDate(prev.to)}</span>
      </h2>
      {range.start <= today && today < range.end && (
        <p className="ts24-warn">
          {`Kỳ đang chạy mới tới ${today.slice(8, 10)}/${today.slice(5, 7)}, kỳ trước đã đủ ngày. Cột Thay đổi chưa phản ánh cả kỳ.`}
        </p>
      )}
      <div className="scroll-x">
        <table className="team-table narrow" aria-label="Theo team">
          <thead>
            <tr>
              <th scope="col" className="name">Team</th>
              <th scope="col">Ticket</th>
              <th scope="col">Kỳ trước</th>
              <th scope="col">Thay đổi</th>
              <th scope="col">Tiền</th>
              <th scope="col">Có BC / Người</th>
            </tr>
          </thead>
          <tbody>
            {teams.map((t) => (
              <tr key={t.team.id}>
                <th scope="row" className="name">
                  {t.team.name}
                </th>
                <LineCells l={t} />
              </tr>
            ))}
            <tr className="off">
              <th scope="row" className="name">
                Không thuộc team
              </th>
              <LineCells l={noTeam} />
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="name">
                Cả phòng
              </th>
              <LineCells l={totals} />
            </tr>
          </tfoot>
        </table>
      </div>

      <h2 className="sec-title">Nhóm kênh × team</h2>
      <div className="scroll-x">
        <table className="team-table narrow" aria-label="Nhóm kênh × team">
          <thead>
            <tr>
              <th scope="col" className="name">Nhóm kênh</th>
              {teams.map((t) => (
                <th scope="col" key={t.team.id} title={t.team.name}>
                  {t.team.shortName}
                </th>
              ))}
              <th scope="col">Không team</th>
              <th scope="col">Tổng</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.name}>
                <th scope="row" className="name">
                  {g.name}
                </th>
                {g.byTeam.map((n, i) => (
                  <td key={teams[i]?.team.id ?? i} className="num">
                    {fmtNumber(n)}
                  </td>
                ))}
                <td className="num">{fmtNumber(g.noTeam)}</td>
                <td className="num">{fmtNumber(g.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <PhanLoaiTable rows={people} totals={totals} showTeam />
      </div>

      <TrendCard team="all" title="Xu hướng cả phòng" initialUnit="month" />
    </section>
  );
}
