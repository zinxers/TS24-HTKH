'use client';

import type { FollowUp, IsoDate, Period } from '@ts24-htkh/shared';
import { useEffect, useRef, useState } from 'react';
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

/**
 * Thẻ "Theo dõi báo cáo" trên bảng team: ai chưa gửi hôm nay; mở ra xem từng người trong kỳ đang chọn (spec Mốc 10b mục 8).
 * `onSettled` báo tải xong (null) hoặc câu lỗi; `hide` khi cha đã hiện một khối lỗi chung; đổi `reload` thì tải lại.
 */
export function FollowUpCard({
  teamId,
  range,
  reload = 0,
  hide = false,
  onSettled,
}: {
  teamId: string;
  range: Period;
  reload?: number;
  hide?: boolean;
  onSettled?: (error: string | null) => void;
}) {
  const { leave } = useCurrentUser();
  const [data, setData] = useState<FollowUp | null>(null);
  const [error, setError] = useState<string | null>(null);
  const card = useRef<HTMLElement>(null);
  const [height, setHeight] = useState<number>(); // chiều cao trước khi tải lại, để bảng bên dưới không nhảy
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let stale = false;
    setError(null);
    setHeight(card.current?.offsetHeight);
    setData(null);
    apiClient.kpi.followUp(teamId, { from: range.start, to: range.end }).then(
      (d) => {
        if (stale) return;
        setData(d);
        onSettled?.(null);
      },
      (e: unknown) => {
        if (stale) return;
        if (e instanceof ApiError && e.status === 401) return void leave();
        setError(errorMessage(e));
        onSettled?.(errorMessage(e));
      },
    );
    return () => {
      stale = true;
    };
    // onSettled chỉ gọi setState của cha, không đưa vào deps để không tải lại.
  }, [teamId, range.start, range.end, leave, reloadKey, reload]);

  if (hide) return null;
  const today = data?.todayMissing;
  const waiting = !data && !error;
  return (
    <section ref={card} className="fu-card" aria-labelledby="fu-h" aria-busy={waiting} style={waiting ? { minHeight: height } : undefined}>
      <h2 id="fu-h" className="sec-title">
        Theo dõi báo cáo
      </h2>
      {error && <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />}
      {waiting && (
        <div className="fu-sk" aria-hidden="true">
          <span className="sk" />
          <span className="sk" />
        </div>
      )}
      {data && (
        <>
          {today && (
            <p className="fu-today">
              {today.length ? (
                <>
                  Hôm nay còn <b>{today.length}</b> người chưa gửi: <b>{today.map((p) => p.name).join(', ')}</b>
                </>
              ) : (
                'Hôm nay mọi người đã gửi'
              )}
            </p>
          )}
          {data.workdays === 0 && <p className="muted">Kỳ này chưa có ngày làm việc nào để theo dõi.</p>}
          {/* todayMissing null (kỳ không chứa hôm nay, Chủ nhật, ngày lễ, cả team nghỉ) thì không có câu tóm tắt: mở sẵn. Người dùng tự đóng, mở thì React giữ nguyên. */}
          {data.workdays > 0 && (
            <details open={!today}>
              <summary>Xem từng người</summary>
              <p className="fu-sum">
                {data.workdays} ngày làm việc (trừ Chủ nhật, ngày lễ; T7 nghỉ theo lịch không tính)
              </p>
              <div className="scroll-x">
                <table role="table" className="team-table fu-table" aria-label="Theo dõi báo cáo">
                  <thead role="rowgroup">
                    <tr role="row">
                      <th role="columnheader" scope="col" className="name">
                        Họ tên
                      </th>
                      <th role="columnheader" scope="col" className="fu-ratio">
                        Đã gửi / Ngày làm
                      </th>
                      <th role="columnheader" scope="col">Thiếu</th>
                      <th role="columnheader" scope="col">8 ngày gần nhất</th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {data.people.map((p) => (
                      <tr role="row" key={p.userId}>
                        <th role="rowheader" scope="row" className="name">
                          <span>{p.name}</span>
                          {/* Màn hẹp ẩn cột Đã gửi / Ngày làm, hiện số dưới tên (team.css). */}
                          <span className="fu-sub">
                            {p.reported}/{p.workdays}
                          </span>
                        </th>
                        <td role="cell" className="fu-ratio">
                          {p.reported}/{p.workdays}
                        </td>
                        <td role="cell" className={p.missing ? 'miss' : undefined}>{p.missing}</td>
                        <td role="cell">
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
            </details>
          )}
        </>
      )}
    </section>
  );
}
