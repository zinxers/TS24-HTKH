import { clearDraft, countDraftRows } from '../kpi/useKpiDraft';
import { clearLastBatch, loadLastBatch } from '../ts24/excel/last-batch';

/** Dữ liệu của người dùng còn trên máy: dòng KPI chưa gửi, dòng của lô Excel gần nhất (`unknown`: số dòng chưa rõ trong đó). */
export function deviceData(userId: string): { draft: number; batch: number; unknown: number } {
  const rows = loadLastBatch(userId)?.rows ?? [];
  return { draft: countDraftRows(userId), batch: rows.length, unknown: rows.filter((r) => r.state === 'unknown').length };
}

export function clearDeviceData(userId: string): void {
  clearDraft(userId);
  clearLastBatch(userId);
}
