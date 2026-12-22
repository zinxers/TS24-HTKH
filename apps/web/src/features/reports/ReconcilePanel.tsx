'use client';

import { previousPeriod, runningMonthPeriod, toVnDate, type Period, type Reconcile } from '@ts24-htkh/shared';
import { useEffect, useRef, useState } from 'react';
import { LoadError } from '../../components/LoadError';
import { ApiError, apiClient } from '../../lib/api-client';
import { errorMessage } from '../accounts/labels';
import { fmtNumber } from '../../lib/format';
import { PeriodPicker } from '../kpi/PeriodPicker';
import { ReconcileFlags } from './ReconcileFlags';
import { ReconcileTable } from './ReconcileTable';
import { saveBlob } from './saveBlob';

/** Nhân viên có ticket ở bất kỳ kênh nào; không dùng `total` vì nó bỏ Nhận thông tin. Một người ở hai khối đếm một. */
const staffWithTickets = (data: Reconcile) =>
  new Set(
    data.teams
      .flatMap((t) => t.rows)
      .filter((r) => !r.manager && Object.values(r.counts).some((n) => n > 0))
      .map((r) => r.userId),
  ).size;

/** Tab Đối soát KPI (chỉ Trưởng phòng; API kiểm quyền). Chỉ xem và tải nên không hỏi xác nhận. */
export function ReconcilePanel({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [range, setRange] = useState<Period>(() => previousPeriod(runningMonthPeriod(toVnDate(new Date()))));
  const [data, setData] = useState<Reconcile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null); // lỗi tải file
  const [downloading, setDownloading] = useState(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Đã rời tab: chỉ còn 401 có ý nghĩa.
  const fail = (e: unknown, show = setError) => {
    if (e instanceof ApiError && e.status === 401) onUnauthorized();
    else if (mounted.current) show(errorMessage(e));
  };

  useEffect(() => {
    let stale = false;
    setError(null);
    setLoadError(null);
    setData(null);
    apiClient.reports.reconcile({ from: range.start, to: range.end }).then(
      (d) => !stale && setData(d),
      (e: unknown) => {
        if (stale) return;
        setData(null);
        fail(e, setLoadError);
      },
    );
    return () => {
      stale = true;
    };
  }, [range, reloadKey]);

  const download = () => {
    if (downloading) return;
    setError(null);
    setDownloading(true);
    apiClient.reports
      .reconcileFile({ from: range.start, to: range.end })
      .then(({ blob, fileName }) => (mounted.current ? saveBlob(blob, fileName) : undefined))
      .catch((e: unknown) => fail(e))
      .finally(() => mounted.current && setDownloading(false));
  };

  return (
    <>
      <PeriodPicker value={range} onChange={setRange} defaultPreset="Tháng trước" />
      {loadError && <LoadError message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />}
      {error && (
        <p role="alert" className="banner-error">
          {error}
        </p>
      )}
      {data && (
        <>
          <div className="stat-row">
            <div className="stat">
              <span className="v">{fmtNumber(data.totals.total)}</span>
              <span className="l">Ticket tính KPI (không gồm Nhận thông tin)</span>
            </div>
            <div className="stat">
              <span className="v">{fmtNumber(data.totals.money)}</span>
              <span className="l">Tổng tiền KPI (đ)</span>
            </div>
            <div className="stat">
              <span className="v">{fmtNumber(staffWithTickets(data))}</span>
              <span className="l">Nhân viên có ticket</span>
            </div>
          </div>
          {data.rateChanged && (
            <p className="rc-warn">
              <b>Đơn giá đổi trong khoảng này.</b> Cột KPI tính theo đơn giá ngày cuối khoảng (dòng đơn giá), nên có thể khác KPI tạm tính.
            </p>
          )}
          <ReconcileTable data={data} />
          <div className="dl">
            <button type="button" className="btn btn-primary" onClick={download} disabled={downloading}>
              Tải file xlsx
            </button>
            <span className="muted">{data.fileName}</span>
          </div>
          <ReconcileFlags flags={data.flags} />
        </>
      )}
    </>
  );
}
