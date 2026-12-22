import type { ExcelRow } from './excel-status';
import { excelCounts } from './excel-status';

export type ExcelFilterKey = 'unknown' | 'err' | 'open';

const GROUPS: [ExcelFilterKey, string][] = [
  ['unknown', 'Chưa rõ'],
  ['err', 'Lỗi'],
  ['open', 'Chưa đóng'],
];

/** Dòng thuộc nhóm đang lọc; `null` là tất cả. */
export const excelFiltered = (rows: ExcelRow[], key: ExcelFilterKey | null) =>
  key === null ? rows : rows.filter((r) => (key === 'open' ? r.state === 'ok' && !r.closed : r.state === key));

/** Chip lọc kết quả lô; không có dòng nào cần xem thì không hiện. */
export function ExcelFilter({ rows, value, onChange }: { rows: ExcelRow[]; value: ExcelFilterKey | null; onChange: (key: ExcelFilterKey | null) => void }) {
  const counts = excelCounts(rows);
  const shown = GROUPS.filter(([key]) => counts[key] > 0);
  if (shown.length === 0) return null;
  return (
    <div className="chips" role="group" aria-label="Lọc kết quả">
      <button type="button" className="chip" aria-pressed={value === null} onClick={() => onChange(null)}>
        Tất cả {rows.length}
      </button>
      {shown.map(([key, label]) => (
        <button key={key} type="button" className="chip" aria-pressed={value === key} onClick={() => onChange(key)}>
          {label} {counts[key]}
        </button>
      ))}
    </div>
  );
}
