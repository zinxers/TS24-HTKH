import { TS24_EMAIL_RE } from './email';
import { ts24Norm, type Ts24Partner } from './ticket';

export const TS24_EXCEL_MAX_BYTES = 4 * 1024 * 1024; // Vercel chặn body quá 4,5 MB
export const TS24_SHEET_MAX_ROWS = 300;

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
  candidates: Ts24Partner[];
  lookupError: string;
};

// Phần chung của hai loại file: bỏ tiêu đề + dòng trống, giới hạn TS24_SHEET_MAX_ROWS dòng.
function dataRows(matrix: string[][]) {
  const data = matrix
    .slice(1)
    .map((r, i) => ({ r, line: i + 2 }))
    .filter((x) => x.r.some((c) => ts24Norm(c ?? '') !== ''));
  return data.length > TS24_SHEET_MAX_ROWS ? null : data;
}
const cell = (r: string[], i: number) => ts24Norm(r[i] ?? '');
const mstError = (mst: string) => (!mst ? 'Thiếu MST' : mst.length > 50 ? 'MST quá dài (tối đa 50 ký tự)' : '');

// Ma trận Excel (dòng đầu là tiêu đề) -> dòng Ticket đã kiểm. Port từ Pure.js ts24SheetRows (nhánh ticket).
export function ts24SheetRows(matrix: string[][]): { rows: Ts24SheetRow[]; error: string } {
  const data = dataRows(matrix);
  if (!data) return { rows: [], error: `Tối đa ${TS24_SHEET_MAX_ROWS} dòng mỗi file` };
  const seen = new Map<string, number>();
  const rows = data.map(({ r, line }) => {
    const mst = cell(r, 0);
    const kenhCode = cell(r, 1).toUpperCase();
    const noiDung = cell(r, 2);
    let error = mstError(mst);
    if (!error && kenhCode !== 'C' && kenhCode !== 'PI') error = 'Kênh tiếp nhận phải là C hoặc PI';
    else if (!error && !noiDung) error = 'Thiếu Nội dung hỗ trợ';
    else if (!error && noiDung.length > 1000) error = 'Nội dung hỗ trợ tối đa 1000 ký tự';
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

export type Ts24EmailSheetRow = {
  line: number;
  mst: string;
  email: string;
  title: string;
  body: string;
  error: string;
  dup?: number;
};

export type Ts24EmailExcelRow = Ts24EmailSheetRow & {
  company: { name: string; vat: string } | null;
  /** Tên liên hệ đã có email này. */
  contact: string | null;
  /** Sẽ tạo liên hệ mới. */
  newContact: boolean;
  lookupError: string;
  /** Người này đã tạo ticket email cùng MST và Tiêu đề trong 7 ngày qua: khách có thể đã nhận mail. */
  maybeSent?: true;
};

// Port từ Pure.js ts24SheetRows (nhánh email). Nội dung chỉ trim hai đầu, giữ xuống dòng giữa.
export function ts24EmailSheetRows(matrix: string[][]): Ts24EmailSheetRow[] | { error: string } {
  const data = dataRows(matrix);
  if (!data) return { error: `Tối đa ${TS24_SHEET_MAX_ROWS} dòng mỗi file` };
  const seen = new Map<string, number>();
  return data.map(({ r, line }) => {
    const mst = cell(r, 0);
    const email = cell(r, 1);
    const title = cell(r, 2);
    const body = String(r[3] ?? '').trim();
    let error = mstError(mst);
    if (!error && !email) error = 'Thiếu Email';
    else if (!error && (email.length > 254 || !TS24_EMAIL_RE.test(email))) error = 'Email không đúng định dạng';
    else if (!error && !title) error = 'Thiếu Tiêu đề';
    else if (!error && title.length > 200) error = 'Tiêu đề tối đa 200 ký tự';
    else if (!error && !body) error = 'Thiếu Nội dung email thông báo';
    else if (!error && body.length > 10000) error = 'Nội dung email tối đa 10000 ký tự';
    const out: Ts24EmailSheetRow = { line, mst, email, title, body, error };
    if (!error) {
      const key = `${mst}|${email.toLowerCase()}|${title}`;
      const first = seen.get(key);
      if (first) out.dup = first;
      else seen.set(key, line);
    }
    return out;
  });
}
