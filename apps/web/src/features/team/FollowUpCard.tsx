'use client';

import type { FollowUp, IsoDate, Period } from '@ts24-htkh/shared';
import { useEffect, useState } from 'react';
import { LoadError } from '../../components/LoadError';
import { ApiError, apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { errorMessage } from '../accounts/labels';

const DOT = (v: boolean | null) =>
  v === null
    ? { cls: 'dn', label: 'Nghỉ theo lịch' }
    : v
      ? { cls: 'd1', label: 'Đã gửi' }
      : { cls: 'd0', label: 'Chưa gửi' };

function Dots({ days, dates }: { days: (boolean | null)[]; dates: IsoDate[] }) {
  return (
    <span className="fu-dots">
      {days.map((v, i) => {
        const d = DOT(v);
        const date = dates[i]!;
        const day = `${date.slice(8, 10)}/${date.slice(5, 7)}`;
        return (
          <span key={date} className="fu-day">
            <i className={d.cls} title={d.label} aria-label={`${day}: ${d.label}`} role="img" />
            <span aria-hidden="true">{day}</span>
          </span>
        );
      })}
    </span>
  );
}

/** Thẻ "Theo dõi báo cáo" dưới bảng team: ai chưa gửi trong các ngày làm việc của kỳ đang chọn (spec Mốc 10b mục 8). */
export function FollowUpCard({ teamId, range }: { teamId: string; range: Period }) {
  const { leave } = useCurrentUser();
  const [data, setData] = useState<FollowUp | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let stale = false;
    setError(null);
    setData(null);
    apiClient.kpi.followUp(teamId, { from: range.start, to: range.end }).then(
      (d) => !stale && setData(d),
      (e: unknown) => {
        if (stale) return;
        if (e instanceof ApiError && e.status === 401) void leave();
        else setError(errorMessage(e));
      },
    );
    return () => {
      stale = true;
    };
  }, [teamId, range.start, range.end, leave, reloadKey]);

  const today = data?.todayMissing;
  return (
    <section className="fu-card" aria-labelledby="fu-h">
      <h2 id="fu-h" className="sec-title">
        Theo dõi báo cáo
      </h2>
      {error && <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />}
      {data && (
        <>
          <p className="fu-sum">
            <span>
              {data.workdays} ngày làm việc (trừ Chủ nhật, ngày lễ; T7 nghỉ theo lịch không tính)
            </span>
            {today &&
              (today.length ? (
                <span>
                  Hôm nay còn <b className="miss">{today.length}</b> người chưa gửi:{' '}
                  {today.map((p) => p.name).join(', ')}
                </span>
              ) : (
                <span>Hôm nay mọi người đã gửi</span>
              ))}
          </p>
          <div className="scroll-x">
            <table className="team-table fu-table" aria-label="Theo dõi báo cáo">
              <thead>
                <tr>
                  <th scope="col" className="name">
                    Họ tên
                  </th>
                  <th scope="col" className="fu-ratio">
                    Đã gửi / Ngày làm
                  </th>
                  <th scope="col">Thiếu</th>
                  <th scope="col">8 ngày gần nhất</th>
                </tr>
              </thead>
              <tbody>
                {data.people.map((p) => (
                  <tr key={p.userId}>
                    <th scope="row" className="name">
                      <span>{p.name}</span>
                      {/* Màn hẹp ẩn cột Đã gửi / Ngày làm, hiện số dưới tên (team.css). */}
                      <span className="fu-sub">
                        {p.reported}/{p.workdays}
                      </span>
                    </th>
                    <td className="fu-ratio">
                      {p.reported}/{p.workdays}
                    </td>
                    <td className={p.missing ? 'miss' : undefined}>{p.missing}</td>
                    <td>
                      <Dots days={p.last8} dates={data.last8Days} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="fu-legend">
            <span>
              <i className="d1" /> Đã gửi
            </span>
            <span>
              <i className="d0" /> Chưa gửi
            </span>
            <span>
              <i className="dn" /> Nghỉ theo lịch
            </span>
          </p>
        </>
      )}
    </section>
  );
}
