import { TS24_CREATE_UNSURE_MSG } from '@ts24-htkh/shared';
import { excelBefore, excelStatus, type ExcelRow } from './excel-status';

/** Phần cần thêm để nạp lại một dòng chưa gửi. */
type Sendable = Pick<ExcelRow, 'kenhCode' | 'dup' | 'dupOf'> & { partner: NonNullable<ExcelRow['partner']>; candidates?: ExcelRow['candidates'] };

/**
 * Dòng cần xem của lô Excel gần nhất, lưu trên máy đang dùng. Chỉ dòng `wait` (chắc chắn chưa gửi) có `send` và nạp lại được.
 * `stamp` đổi sau mỗi lần nhận: tab khác đã nhận rồi ghi lại cùng dòng thì danh sách cũ không khớp nữa, `claimWaiting` từ chối.
 */
export type LastBatch = {
  at: string;
  rows: { line: number; mst: string; khach: string; noiDung: string; state: 'unknown' | 'err' | 'wait'; text: string; send?: Sendable; stamp?: string }[];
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

/** Khách của các dòng cùng nội dung đã gửi; dòng còn chờ thì tự nằm trong danh sách khi nạp lại. */
const sentBefore = (rows: ExcelRow[], r: ExcelRow) =>
  excelBefore(rows, r)?.filter((x) => x.state !== 'wait').map(({ line, partnerId }) => ({ line, partnerId }));

/**
 * Gọi mỗi khi một dòng đổi trạng thái, trước cả lúc gửi. Dòng `run` ghi thẳng là chưa rõ:
 * tab đóng giữa chừng thì ticket có thể đã được tạo.
 */
export function saveLastBatch(userId: string, batchId: string, rows: ExcelRow[]): void {
  const next = read(userId);
  // Nhận là bỏ hết dòng chờ khỏi mục, nên lần ghi đầu sau khi nhận có mã mới; các lần ghi sau trong lô giữ mã đó.
  const stamp = waitingOf(userId, batchId)[0]?.stamp ?? crypto.randomUUID();
  const keep = rows.flatMap((r): LastBatch['rows'] => {
    if (r.state === 'ok') return [];
    const state = r.state === 'run' ? 'unknown' : r.state;
    const text = state === 'err' ? excelStatus(r).text.slice(2) : state === 'wait' ? 'Chưa gửi' : TS24_CREATE_UNSURE_MSG;
    return [{ line: r.line, mst: r.mst, khach: r.partner?.name ?? '', noiDung: r.noiDung, state, text, ...(state === 'wait' && { stamp }), ...(state === 'wait' && r.partner && { send: { kenhCode: r.kenhCode, partner: r.partner, dup: r.dup, dupOf: r.dup ? sentBefore(rows, r) : undefined, candidates: r.candidates.length > 0 ? r.candidates : undefined } }) }];
  });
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

/** Dòng chưa gửi mà lô `batchId` đang nhớ. */
export const waitingOf = (userId: string, batchId: string): LastBatch['rows'] => read(userId)[batchId]?.rows.filter((r) => r.state === 'wait') ?? [];

/**
 * Nhận các dòng chưa gửi để tạo: bỏ chúng khỏi bộ nhớ, giữ mọi dòng khác. Trả false khi thiếu dòng nào
 * (tab khác đã nhận hoặc đã chạy) hoặc không ghi được: khi đó không được tạo, sẽ trùng ticket.
 */
export function claimWaiting(userId: string, waiting: LastBatch['rows']): boolean {
  const need = waiting.map((r) => JSON.stringify(r));
  const left = Object.entries(read(userId)).flatMap(([id, b]) => {
    if (!Array.isArray(b?.rows)) return [];
    const rows = b.rows.filter((r) => {
      const i = need.indexOf(JSON.stringify(r));
      if (i >= 0) need.splice(i, 1);
      return i < 0;
    });
    return rows.length > 0 ? [[id, { ...b, rows }]] : [];
  });
  if (need.length > 0) return false;
  try {
    localStorage.setItem(keyOf(userId), JSON.stringify(Object.fromEntries(left)));
    return true;
  } catch {
    return false;
  }
}

/**
 * Ghi khách mới cho dòng chưa gửi `target` đang nhớ, trả danh sách `claim` mới.
 * Không còn đúng dòng đó (tab khác đã nhận) thì không ghi: ghi lại sẽ tạo trùng ticket.
 */
export function repickWaiting(userId: string, claim: LastBatch['rows'], target: LastBatch['rows'][number], partner: Sendable['partner']): LastBatch['rows'] {
  const stored = read(userId);
  const key = JSON.stringify(target);
  const next = { ...target, khach: partner.name, send: { ...target.send!, partner } };
  for (const b of Object.values(stored)) {
    const i = Array.isArray(b?.rows) ? b.rows.findIndex((r) => JSON.stringify(r) === key) : -1;
    if (i < 0) continue;
    b.rows[i] = next;
    try {
      localStorage.setItem(keyOf(userId), JSON.stringify(stored));
    } catch {
      return claim;
    }
    return claim.map((r) => (r === target ? next : r));
  }
  return claim;
}

export function clearLastBatch(userId: string): void {
  try {
    localStorage.removeItem(keyOf(userId));
  } catch {
    /* như trên */
  }
}
