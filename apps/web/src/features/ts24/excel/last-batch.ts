import { TS24_CREATE_UNSURE_MSG } from '@ts24-htkh/shared';
import { excelStatus, type ExcelRow } from './excel-status';

/** Dòng cần xem của lô Excel gần nhất, lưu trên máy đang dùng; chỉ để xem, không bao giờ gửi lại. */
export type LastBatch = {
  at: string;
  rows: { line: number; mst: string; khach: string; noiDung: string; state: 'unknown' | 'err' | 'wait'; text: string }[];
};

/** Mỗi lô một mục: hai tab chạy cùng lúc không ghi đè nhau. */
type Stored = Record<string, LastBatch>;

const keyOf = (userId: string) => `ts24-htkh:ts24-last-batch:${userId}`;

function read(userId: string): Stored {
  try {
    return Object(JSON.parse(localStorage.getItem(keyOf(userId)) ?? '{}')) as Stored;
  } catch {
    return {};
  }
}

/**
 * Gọi mỗi khi một dòng đổi trạng thái, trước cả lúc gửi. Dòng `run` ghi thẳng là chưa rõ:
 * tab đóng giữa chừng thì ticket có thể đã được tạo.
 */
export function saveLastBatch(userId: string, batchId: string, rows: ExcelRow[]): void {
  const keep = rows.flatMap((r): LastBatch['rows'] => {
    if (r.state === 'ok') return [];
    const state = r.state === 'run' ? 'unknown' : r.state;
    const text = state === 'err' ? excelStatus(r).text.slice(2) : state === 'wait' ? 'Chưa gửi' : TS24_CREATE_UNSURE_MSG;
    return [{ line: r.line, mst: r.mst, khach: r.partner?.name ?? '', noiDung: r.noiDung, state, text }];
  });
  const next = read(userId);
  if (keep.length > 0) next[batchId] = { at: new Date().toISOString(), rows: keep };
  else delete next[batchId];
  if (Object.keys(next).length === 0) return clearLastBatch(userId);
  try {
    localStorage.setItem(keyOf(userId), JSON.stringify(next));
  } catch {
    /* không lưu được thì chỉ mất phần nhớ */
  }
}

export function loadLastBatch(userId: string): LastBatch | null {
  const batches = Object.values(read(userId)).filter((b) => b && !Number.isNaN(Date.parse(b.at)) && Array.isArray(b.rows));
  const rows = batches.flatMap((b) => b.rows.filter((r) => ['unknown', 'err', 'wait'].includes(r?.state)));
  return rows.length > 0 ? { at: batches.map((b) => b.at).sort().at(-1)!, rows } : null;
}

export function clearLastBatch(userId: string): void {
  try {
    localStorage.removeItem(keyOf(userId));
  } catch {
    /* như trên */
  }
}
