import type { Ts24ExcelRow } from '@ts24-htkh/shared';
import type { BatchItem } from '../images/ticket-batch';
import { nameOnly } from '../PartnerCell';

/** Khách của một dòng đã gửi có cùng nội dung. */
type DupOf = { line: number; partnerId?: number };

/** Một dòng Excel: `err` khi dòng lỗi hoặc không có khách (không bao giờ gửi); còn lại `wait`. */
export type ExcelRow = BatchItem & Ts24ExcelRow & {
  closed: boolean;
  /** Dòng nạp lại: các dòng cùng nội dung đã gửi ở lô trước, không còn trong danh sách. */
  dupOf?: DupOf[];
};

export type ExcelTone = 'wait' | 'warn' | 'run' | 'ok' | 'err' | 'unknown';

/** Chữ ở cột Trạng thái, nguyên văn bản cũ (Ts24.html:667-671, 736, 753). */
export function excelStatus(r: ExcelRow): { text: string; tone: ExcelTone } {
  switch (r.state) {
    case 'run':
      return { text: 'Đang tạo…', tone: 'run' };
    case 'ok': {
      const w = r.result?.warning;
      const text = `✓ ${r.result?.name || 'Đã tạo'}${r.closed ? ' (đã đóng)' : ''}${w ? ` — ${w}` : ''}`;
      return { text, tone: w ? 'warn' : 'ok' };
    }
    case 'unknown':
      return { text: `? ${r.error ?? ''}`, tone: 'unknown' };
    case 'err':
      return { text: `✗ ${r.error || r.lookupError || `Không tìm thấy khách hàng có MST ${r.mst}`}`, tone: 'err' };
    default: {
      const check = nameOnly(r);
      return { text: `Chờ${check ? ', kiểm tra khách' : ''}${r.dup ? ` — Trùng dòng ${r.dup}` : ''}`, tone: check || r.dup ? 'warn' : 'wait' };
    }
  }
}

/** Các dòng cùng nội dung đứng trước `r`, theo số dòng. `null` khi không biết khách của dòng gốc (lô nhớ từ bản cũ). */
export function excelBefore(rows: ExcelRow[], r: ExcelRow): (DupOf & { state?: ExcelRow['state'] })[] | null {
  // So cả nội dung: nạp lại hai lô cùng lúc thì số dòng có thể trùng nhau.
  const alike = rows.filter((x) => (x.line === r.dup || x.dup === r.dup) && x.mst === r.mst && x.kenhCode === r.kenhCode && x.noiDung === r.noiDung);
  if (!r.dupOf && !alike.some((x) => x.line === r.dup)) return null;
  const here = alike.filter((x) => x.line < r.line || (x.line === r.line && rows.indexOf(x) < rows.indexOf(r))).map((x) => ({ line: x.line, partnerId: x.partner?.id, state: x.state }));
  return [...(r.dupOf ?? []), ...here].sort((a, b) => a.line - b.line);
}

/** Tính lại `dup` theo khách đang chọn: cùng nội dung nhưng khác khách thì không phải dòng trùng. Chỉ để hiện; phần nhớ giữ `dup` gốc. */
export function excelDups(rows: ExcelRow[]): ExcelRow[] {
  return rows.map((r) => {
    const before = r.dup ? excelBefore(rows, r) : null;
    return before ? { ...r, dup: before.find((x) => x.partnerId === r.partner?.id)?.line } : r;
  });
}

/** Tổng kết lô: x đã tạo, z đã đóng, k dòng nháp, left còn chờ. Lỗi và chưa rõ đếm riêng bằng `excelCounts`. */
export const excelSummary = (x: number, z: number, k: number, left: number): string =>
  `Đã tạo ${x} ticket, đóng ${z}, thêm ${k} dòng nháp vào Báo cáo.${left ? ` Còn ${left} dòng chờ.` : ''}`;

export function excelCounts(rows: ExcelRow[]) {
  const n = { ok: 0, closed: 0, open: 0, unknown: 0, err: 0, wait: 0 };
  for (const r of rows) {
    if (r.state === 'run') continue;
    n[r.state]++;
    if (r.state === 'ok') n[r.closed ? 'closed' : 'open']++;
  }
  return n;
}
