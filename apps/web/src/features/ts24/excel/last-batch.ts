import { TS24_CREATE_UNSURE_MSG } from '@ts24-htkh/shared';
import { excelStatus, type ExcelRow } from './excel-status';

/** Dòng cần xem của lô Excel gần nhất, lưu trên máy đang dùng; chỉ để xem, không bao giờ gửi lại. */
export type LastBatch = {
  at: string;
  rows: { line: number; mst: string; khach: string; noiDung: string; state: 'unknown' | 'err' | 'wait'; text: string }[];
};

const keyOf = (userId: string) => `ts24-htkh:ts24-last-batch:${userId}`;

/**
 * Gọi mỗi khi một dòng đổi trạng thái, trước cả lúc gửi. Dòng `run` ghi thẳng là chưa rõ:
 * tab đóng giữa chừng thì ticket có thể đã được tạo.
 */
export function saveLastBatch(userId: string, rows: ExcelRow[]): void {
  const keep = rows.flatMap((r): LastBatch['rows'] => {
    if (r.state === 'ok') return [];
    const state = r.state === 'run' ? 'unknown' : r.state;
    const text = state === 'err' ? excelStatus(r).text.slice(2) : state === 'wait' ? 'Chưa gửi' : TS24_CREATE_UNSURE_MSG;
    return [{ line: r.line, mst: r.mst, khach: r.partner?.name ?? '', noiDung: r.noiDung, state, text }];
  });
  if (keep.length === 0) return clearLastBatch(userId);
  try {
    localStorage.setItem(keyOf(userId), JSON.stringify({ at: new Date().toISOString(), rows: keep } satisfies LastBatch));
  } catch {
    /* không lưu được thì chỉ mất phần nhớ */
  }
}

export function loadLastBatch(userId: string): LastBatch | null {
  try {
    const b = JSON.parse(localStorage.getItem(keyOf(userId)) ?? 'null') as LastBatch | null;
    if (!b || Number.isNaN(Date.parse(b.at)) || !Array.isArray(b.rows)) return null;
    const rows = b.rows.filter((r) => ['unknown', 'err', 'wait'].includes(r?.state));
    return rows.length > 0 ? { at: b.at, rows } : null;
  } catch {
    return null;
  }
}

export function clearLastBatch(userId: string): void {
  try {
    localStorage.removeItem(keyOf(userId));
  } catch {
    /* như trên */
  }
}
