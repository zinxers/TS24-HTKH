import { readFirstSheet } from '@ts24-htkh/xlsx-report';
import { ts24SheetRows, type Ts24ExcelRow, type Ts24LookupItem } from '@ts24-htkh/shared';
import { ValidationError } from '../../errors';

type Lookup = (msts: string[]) => Promise<{ items: Ts24LookupItem[] }>;

/** Đọc sheet đầu của file Excel, kiểm từng dòng, tra khách một lần cho các MST hợp lệ không trùng. */
export async function ts24ReadExcel(bytes: Uint8Array, lookup: Lookup): Promise<{ rows: Ts24ExcelRow[] }> {
  let matrix: string[][];
  try {
    matrix = readFirstSheet(bytes);
  } catch {
    throw new ValidationError('Không đọc được file Excel, vui lòng kiểm tra lại');
  }
  const { rows, error } = ts24SheetRows(matrix);
  if (error) throw new ValidationError(error);
  if (rows.length === 0) throw new ValidationError('File không có dòng dữ liệu');

  const msts = [...new Set(rows.filter((r) => !r.error).map((r) => r.mst))];
  const found = new Map<string, Ts24LookupItem>();
  if (msts.length) for (const it of (await lookup(msts)).items) found.set(it.mst, it);

  return {
    rows: rows.map((r): Ts24ExcelRow => {
      if (r.error) return { ...r, partner: null, candidates: [], lookupError: '' };
      const it = found.get(r.mst);
      if (it?.partner) return { ...r, partner: { id: it.partner.id, name: it.partner.name }, candidates: it.candidates, lookupError: '' };
      return { ...r, partner: null, candidates: [], lookupError: it?.error || `Không tìm thấy khách hàng có MST ${r.mst}` };
    }),
  };
}
