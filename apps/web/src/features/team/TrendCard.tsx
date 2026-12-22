'use client';

import { tsWeekNumber, type KpiTrend } from '@ts24-htkh/shared';
import { useEffect, useState } from 'react';
import { LoadError } from '../../components/LoadError';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../accounts/labels';
import { fmtNumber } from '../../lib/format';

type Unit = KpiTrend['unit'];
const UNITS: { unit: Unit; label: string }[] = [
  { unit: 'week', label: '12 tuần' },
  { unit: 'month', label: '6 tháng' },
];

/** Cột ticket theo kỳ TS24, vẽ bằng CSS. `team` = uuid hoặc 'all' (cả phòng, cộng mọi team). */
export function TrendCard({ team, title, initialUnit = 'week' }: { team: string; title: string; initialUnit?: Unit }) {
  const [unit, setUnit] = useState<Unit>(initialUnit);
  const [data, setData] = useState<KpiTrend | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let stale = false;
    setError(null);
    apiClient.kpi.trend(team, unit).then(
      (d) => !stale && setData(d),
      (e: unknown) => !stale && (setData(null), setError(errorMessage(e))),
    );
    return () => {
      stale = true;
    };
  }, [team, unit, reloadKey]);

  const cols = (data?.periods ?? []).map((p) => ({
    label: unit === 'week' ? `T${tsWeekNumber(p.from)}` : `T${Number(p.to.slice(5, 7))}`,
    running: p.running,
    total: p.total,
    money: p.money,
  }));
  const max = Math.max(0, ...cols.map((c) => c.total));
  const span = UNITS.find((u) => u.unit === unit)!.label;
  const unitName = unit === 'week' ? 'Tuần' : 'Tháng';

  return (
    <>
      <div className="head-row trend-head">
        <h2 className="sec-title">
          {title} <span className="muted">{span} gần nhất, không theo kỳ đang chọn</span>
        </h2>
        <div className="chips" role="group" aria-label="Đơn vị xu hướng">
          {UNITS.map((u) => (
            <button key={u.unit} className="chip" type="button" aria-pressed={unit === u.unit} onClick={() => setUnit(u.unit)}>
              {u.label}
            </button>
          ))}
        </div>
      </div>
      {error && <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />}
      {data?.unit === unit &&
        !error &&
        (max === 0 ? (
          <p className="muted">Chưa có dữ liệu</p>
        ) : (
          <>
            <ul className={unit === 'month' ? 'trend m6' : 'trend'} aria-label={`Ticket ${span} TS24 gần nhất`}>
              {cols.map((c) => (
                <li key={c.label} className={c.running ? 'col running' : 'col'}>
                  <span className="n">{fmtNumber(c.total)}</span>
                  {/* Chừa 40px cho số và nhãn: để 100% thì các cột cao bị ép về cùng chiều cao. */}
                  <span className="b" style={{ height: `calc((100% - 40px) * ${c.total / max})` }} />
                  {c.label}
                </li>
              ))}
            </ul>
            <p className="muted">Cột mờ là {unitName.toLowerCase()} đang chạy, chưa đủ ngày.</p>
            <details className="trend-data">
              <summary>Xem bảng số</summary>
              <table className="sum-table" aria-label={`Số liệu ${span} TS24 gần nhất`}>
                <thead>
                  <tr>
                    <th scope="col">{unitName}</th>
                    <th scope="col" className="num">Ticket</th>
                    <th scope="col" className="num">Tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {cols.map((c) => (
                    <tr key={c.label}>
                      <td>{`${c.label}${c.running ? ' (đang chạy)' : ''}`}</td>
                      <td className="num">{fmtNumber(c.total)}</td>
                      <td className="num">{fmtNumber(c.money)} đ</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        ))}
    </>
  );
}
