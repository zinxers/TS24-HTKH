import { checkKpiRow } from '@ts24-htkh/shared';
import { checkHeader, dataRows, normEmail, parseVnTimestamp } from './cells';
import { HEADERS, type KpiIn, type Reject } from './model';

export function mapKpi(matrix: string[][]): { kpi: KpiIn[]; rejects: Reject[] } {
  checkHeader('KPI', matrix[0] ?? [], HEADERS.KPI);
  const kpi: KpiIn[] = [];
  const rejects: Reject[] = [];
  const seen = new Set<string>();
  for (const { row, cells } of dataRows(matrix)) {
    const c = (i: number) => (cells[i] ?? '').trim();
    const email = normEmail(c(1));
    const createdAt = parseVnTimestamp(c(0));
    const checked = checkKpiRow({ rowId: c(8), ticket: c(3), kenh: c(5), phanLoai: c(6), noiDung: c(7) });
    const reason = !email ? 'Email trống'
      : !createdAt ? 'Timestamp không đọc được'
        : checked.errors.length > 0 ? checked.errors.map((e) => e.message).join('; ')
          : seen.has(c(8)) ? 'Row ID trùng'
            : null;
    if (reason || !checked.row || !createdAt) { rejects.push({ tab: 'KPI', row, reason: reason ?? '' }); continue; }
    seen.add(c(8));
    const { rowId, ticket, kenh, phanLoai, noiDung } = checked.row;
    kpi.push({ row, rowId, email, fullName: c(2).normalize('NFC'), teamName: c(4) || null, ticket, kenh, phanLoai, noiDung, createdAt });
  }
  return { kpi, rejects };
}
