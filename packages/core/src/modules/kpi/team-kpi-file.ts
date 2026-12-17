import type { KpiItemRow } from '@ts24-htkh/db';
import type { Kenh, KpiRange, PhanLoai, TeamKpi } from '@ts24-htkh/shared';
import { buildTableWorkbook } from '@ts24-htkh/xlsx-report';
import { teamKpiSheets } from './kpi-export';

/** Bỏ dấu nhưng giữ hoa thường; ký tự ngoài [A-Za-z0-9-] thành `-`. */
const asciiName = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9-]/g, '-');

/** Dựng file Excel KPI team từ bảng tổng hợp và các dòng chi tiết. */
export function teamKpiFile(
  report: TeamKpi,
  all: (KpiItemRow & { full_name: string })[],
  range: KpiRange,
): { fileName: string; bytes: Uint8Array } {
  const items = all.map((i) => ({
    createdAt: i.created_at,
    ticket: i.ticket,
    kenh: i.kenh as Kenh,
    phanLoai: i.phan_loai as PhanLoai,
    noiDung: i.noi_dung,
    amount: i.amount,
    fullName: i.full_name,
  }));
  return {
    fileName: `KPI-team-${asciiName(report.team.shortName)}_${range.from}_${range.to}.xlsx`,
    bytes: buildTableWorkbook(teamKpiSheets(report, items)),
  };
}
