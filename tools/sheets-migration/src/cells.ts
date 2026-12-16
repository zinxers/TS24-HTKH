import type { IsoDate } from '@ts24-htkh/shared';

export const normEmail = (s: string): string => s.trim().toLowerCase();

// Như Weekly.js: Sheet thêm ' trước ô bắt đầu bằng = + - @ để không thành công thức.
export const unquote = (s: string): string => s.replace(/^'(?=[=+\-@])/, '');

const VN_TS = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})$/;

// Giờ Việt Nam là UTC+7, không DST.
export function parseVnTimestamp(s: string): string | null {
  const m = VN_TS.exec(s.trim());
  if (!m) return null;
  const [d, mo, y, h, mi, se] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  const ms = Date.UTC(y, mo - 1, d, h - 7, mi, se);
  const back = new Date(ms + 7 * 3_600_000);
  const ok = back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d
    && back.getUTCHours() === h && back.getUTCMinutes() === mi && back.getUTCSeconds() === se;
  return ok ? new Date(ms).toISOString() : null;
}

function ymd(y: number, mo: number, d: number): IsoDate | null {
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10) as IsoDate;
}

export function parseSheetDate(s: string): IsoDate | null {
  const t = s.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return ymd(Number(m[3]), Number(m[2]), Number(m[1]));
  if (/^\d+$/.test(t)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(t) * 86_400_000);
    const y = d.getUTCFullYear();
    return Number.isNaN(y) || y < 1900 || y > 2100 ? null : (d.toISOString().slice(0, 10) as IsoDate);
  }
  return null;
}

export function checkHeader(tab: string, row: string[], expected: readonly string[]): void {
  if (expected.some((h, i) => (row[i] ?? '').trim() !== h)) {
    throw new Error(`Tab ${tab}: dòng tiêu đề không đúng mẫu hệ thống cũ`);
  }
}

/** Bỏ dòng tiêu đề và dòng trống hoàn toàn; row là số dòng trên Sheet. */
export function dataRows(matrix: string[][]): { row: number; cells: string[] }[] {
  return matrix
    .map((cells, i) => ({ row: i + 1, cells }))
    .slice(1)
    .filter((r) => r.cells.some((c) => c.trim() !== ''));
}
