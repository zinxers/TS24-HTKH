'use client';

import {
  KENH_GROUPS,
  toVnDate,
  type KpiLine,
  type MyKpi,
  type Period,
} from '@ts24-htkh/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { LoadError } from '../../components/LoadError';
import { PageHead } from '../../components/PageHead';
import { ContentSkeleton } from '../../components/shell/PageSkeleton';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../accounts/labels';
import { fmtDate, fmtNumber } from '../../lib/format';
import { useCurrentUser } from '../../lib/current-user';
import { ExportButton } from './ExportButton';
import { PeriodPicker, defaultPeriod } from './PeriodPicker';

/** KPI của chính người đăng nhập theo khoảng ngày; mặc định kỳ tháng đang chạy. */
export function MyKpiScreen() {
  const { me } = useCurrentUser();
  const [teamName, setTeamName] = useState<string | null>(null);
  const [range, setRange] = useState<Period>(defaultPeriod);
  const [kpi, setKpi] = useState<MyKpi | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null); // lỗi xuất file

  useEffect(() => {
    if (!me.teamId) return;
    // Tên team chỉ để hiển thị; không tải được thì bỏ qua.
    apiClient.teams.list().then(
      (teams) => setTeamName(teams.find((t) => t.id === me.teamId)?.name ?? null),
      () => undefined,
    );
  }, [me]);

  useEffect(() => {
    let stale = false;
    setError(null);
    setLoadError(null);
    apiClient.kpi.mine({ from: range.start, to: range.end }).then(
      (data) => !stale && setKpi(data),
      (e: unknown) => !stale && (setKpi(null), setLoadError(errorMessage(e))),
    );
    return () => {
      stale = true;
    };
  }, [me, range, reloadKey]);

  return (
    <>
      <PageHead title="KPI của tôi" desc="Số ticket và tiền KPI theo kỳ." count={teamName}>
        <ExportButton load={() => apiClient.kpi.mineFile({ from: range.start, to: range.end })} onError={setError} />
        <Link className="btn btn-secondary" href="/kpi/rates">
          Đơn giá
        </Link>
        <Link className="btn btn-secondary" href="/kpi">
          Báo cáo KPI
        </Link>
      </PageHead>

      <PeriodPicker value={range} onChange={setRange} />

      {error && (
        <p role="alert" className="banner-error">
          {error}
        </p>
      )}
      {loadError && <LoadError message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />}
      {!kpi && !loadError && <ContentSkeleton cards={2} />}
      {kpi && <KpiResult kpi={kpi} />}
    </>
  );
}

function KpiResult({ kpi }: { kpi: MyKpi }) {
  const line = (kenh: string) => kpi.lines.find((l) => l.kenh === kenh) as KpiLine;
  return (
    <>
      <div className="stat-row">
        <div className="stat">
          <span className="v">{fmtNumber(kpi.tongSoLuong)}</span>
          <span className="l">Tổng số lượng</span>
        </div>
        <div className="stat">
          <span className="v">{fmtNumber(kpi.tongTien)} đ</span>
          <span className="l">Tổng thành tiền</span>
        </div>
      </div>

      <div className="table-wrap">
        <table className="sum-table" aria-label="Tổng hợp theo kênh">
          <thead>
            <tr>
              <th scope="col">Kênh - Tình trạng</th>
              <th scope="col" className="num">Số lượng</th>
              <th scope="col" className="num">Đơn giá</th>
              <th scope="col" className="num">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {KENH_GROUPS.map((g) => {
              const lines = g.kenh.map(line);
              return [
                <tr className="grp" key={`g:${g.name}`}>
                  <th scope="row">{g.name}</th>
                  <td className="num">{fmtNumber(lines.reduce((s, l) => s + l.soLuong, 0))}</td>
                  <td />
                  <td className="num">{fmtNumber(lines.reduce((s, l) => s + l.thanhTien, 0))}</td>
                </tr>,
                ...lines.map((l) => (
                  <tr key={`k:${l.kenh}`}>
                    <td className="kenh">{l.kenh}</td>
                    <td className="num">{fmtNumber(l.soLuong)}</td>
                    {l.donGia === null ? (
                      <td className="num multi">Nhiều mức</td>
                    ) : (
                      <td className="num">{fmtNumber(l.donGia)}</td>
                    )}
                    <td className="num">{fmtNumber(l.thanhTien)}</td>
                  </tr>
                )),
              ];
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Tổng</th>
              <td className="num">{fmtNumber(kpi.tongSoLuong)}</td>
              <td />
              <td className="num">{fmtNumber(kpi.tongTien)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="muted">
        &quot;Nhiều mức&quot;: trong kỳ có hơn một đơn giá nên chỉ hiện thành tiền. Đơn vị: đồng.
      </p>

      <h2 className="sec-title">
        Dòng đã gửi <span className="muted">· {fmtNumber(kpi.items.length)} dòng, mới nhất trước</span>
      </h2>
      <div className="table-wrap">
        <table className="sent-table" aria-label="Dòng đã gửi">
          <thead>
            <tr>
              <th scope="col" style={{ width: 110 }}>Ngày</th>
              <th scope="col" style={{ width: 140 }}>Ticket</th>
              <th scope="col" style={{ width: 200 }}>Kênh - Tình trạng</th>
              <th scope="col" style={{ width: 220 }}>Phân loại</th>
              <th scope="col">Nội dung</th>
            </tr>
          </thead>
          <tbody>
            {kpi.items.map((i, idx) => (
              <tr key={`${i.createdAt}-${idx}`}>
                <td className="d">{fmtDate(toVnDate(new Date(i.createdAt)))}</td>
                <td className="t tk">{i.ticket}</td>
                <td className="k">{i.kenh}</td>
                <td className="k">{i.phanLoai}</td>
                <td className="n">{i.noiDung}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
