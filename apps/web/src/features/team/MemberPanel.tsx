'use client';

import { toVnDate, type Period, type TeamMemberKpi } from '@ts24-htkh/shared';
import { useEffect, useRef, useState } from 'react';
import { LoadError } from '../../components/LoadError';
import { Avatar } from '../../components/Avatar';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../accounts/labels';
import { fmtDate, fmtNumber } from '../../lib/format';

const PAGE = 50;
const vnTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fmtInstant = (iso: string) => `${fmtDate(toVnDate(new Date(iso)))} ${vnTime.format(new Date(iso))}`;

/** Các dòng KPI của một thành viên trong kỳ, hiện ngay dưới bảng team. Chỉ xem. */
export function MemberPanel({ teamId, userId, range, onClose }: { teamId: string; userId: string; range: Period; onClose: () => void }) {
  const [data, setData] = useState<TeamMemberKpi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const panelRef = useRef<HTMLElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);

  // Khung nằm dưới bảng, có thể ngoài tầm nhìn: đưa người dùng tới đó. Nút Đóng trả focus về tên đã bấm (TeamTable).
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
    panelRef.current?.scrollIntoView({ block: 'start' });
  }, [userId]);

  useEffect(() => {
    let stale = false;
    setData(null);
    setError(null);
    setLimit(PAGE);
    apiClient.kpi.member(teamId, userId, { from: range.start, to: range.end }).then(
      (d) => !stale && setData(d),
      (e: unknown) => !stale && setError(errorMessage(e)),
    );
    return () => {
      stale = true;
    };
  }, [teamId, userId, range, reloadKey]);

  const total = data?.items.length ?? 0;
  const rest = total - limit;
  return (
    <section ref={panelRef} tabIndex={-1} className="member" aria-label="Chi tiết thành viên">
      <div className="head-row">
        <div className="with-avatar">
          {data && <Avatar userId={data.userId} fullName={data.fullName} avatarKey={data.avatarKey} size={40} />}
          <h3>{data ? `${data.fullName} · ${fmtNumber(data.items.length)} ticket · ${fmtNumber(data.money)} đ` : 'Đang tải…'}</h3>
        </div>
        <button className="text-btn" type="button" onClick={onClose}>
          Đóng
        </button>
      </div>
      {error && <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />}
      {data && (
        <table className="sent-table" aria-label="Dòng KPI của thành viên">
          <thead>
            <tr>
              <th scope="col" style={{ width: 150 }}>Thời điểm</th>
              <th scope="col" style={{ width: 140 }}>Ticket</th>
              <th scope="col" style={{ width: 200 }}>Kênh - Tình trạng</th>
              <th scope="col" style={{ width: 220 }}>Phân loại</th>
              <th scope="col">Nội dung</th>
            </tr>
          </thead>
          <tbody>
            {data.items.slice(0, limit).map((i, idx) => (
              <tr key={`${i.createdAt}-${idx}`}>
                <td className="d">{fmtInstant(i.createdAt)}</td>
                <td className="t tk">{i.ticket}</td>
                <td className="k">{i.kenh}</td>
                <td className="k">{i.phanLoai}</td>
                <td className="n">{i.noiDung}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {total > PAGE && (
        <div className="more-row">
          {rest > 0 && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setLimit(limit + PAGE);
                if (rest <= PAGE) countRef.current?.focus(); // nút sắp mất
              }}
            >
              Xem thêm {Math.min(PAGE, rest)} dòng
            </button>
          )}
          <span ref={countRef} tabIndex={-1} className="muted">
            {`Đang hiện ${fmtNumber(Math.min(limit, total))} / ${fmtNumber(total)}`}
          </span>
        </div>
      )}
    </section>
  );
}
