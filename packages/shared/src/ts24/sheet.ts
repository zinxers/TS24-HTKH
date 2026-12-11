import { ts24Norm } from './ticket';

export const TS24_EXCEL_MAX_BYTES = 5 * 1024 * 1024;
export const TS24_SHEET_MAX_ROWS = 200;

export type Ts24SheetRow = {
  line: number;
  mst: string;
  kenhCode: string;
  noiDung: string;
  error: string;
  dup?: number;
};

// Kết quả API tạo lô từ Excel: dòng đã kiểm + khách tra được.
export type Ts24ExcelRow = Ts24SheetRow & {
  partner: { id: number; name: string } | null;
  lookupError: string;
};

// Ma trận Excel (dòng đầu là tiêu đề) -> dòng Ticket đã kiểm. Port từ Pure.js ts24SheetRows (nhánh ticket).
export function ts24SheetRows(matrix: string[][]): { rows: Ts24SheetRow[]; error: string } {
  const cell = (r: string[], i: number) => ts24Norm(r[i] ?? '');
  const data = matrix
    .slice(1)
    .map((r, i) => ({ r, line: i + 2 }))
    .filter((x) => x.r.some((c) => ts24Norm(c ?? '') !== ''));
  if (data.length > TS24_SHEET_MAX_ROWS) return { rows: [], error: 'Tối đa 200 dòng mỗi file' };
  const seen = new Map<string, number>();
  const rows = data.map(({ r, line }) => {
    const mst = cell(r, 0);
    const kenhCode = cell(r, 1).toUpperCase();
    const noiDung = cell(r, 2);
    let error = '';
    if (!mst) error = 'Thiếu MST';
    else if (mst.length > 50) error = 'MST quá dài (tối đa 50 ký tự)';
    else if (kenhCode !== 'C' && kenhCode !== 'PI') error = 'Kênh tiếp nhận phải là C hoặc PI';
    else if (!noiDung) error = 'Thiếu Nội dung hỗ trợ';
    else if (noiDung.length > 1000) error = 'Nội dung hỗ trợ tối đa 1000 ký tự';
    const out: Ts24SheetRow = { line, mst, kenhCode, noiDung, error };
    if (!error) {
      const key = `${mst}|${kenhCode}|${noiDung}`; // chỉ dòng hợp lệ mới được ghi nhớ làm "dòng gốc"
      const first = seen.get(key);
      if (first) out.dup = first;
      else seen.set(key, line);
    }
    return out;
  });
  return { rows, error: '' };
}
