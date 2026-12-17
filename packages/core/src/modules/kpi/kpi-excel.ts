import {
  KENH,
  KPI_TEMPLATE_EXAMPLE,
  kpiImportRows,
  MAX_ROWS_PER_SUBMIT,
  PHAN_LOAI,
  type KpiImportRow,
} from '@ts24-htkh/shared';
import { buildTableWorkbook, readFirstSheet } from '@ts24-htkh/xlsx-report';
import { ValidationError } from '../../errors';

const HEADER = ['Ticket Number', 'Kênh - Tình trạng', 'Phân loại Ticket', 'Nội dung hỗ trợ'];

/** Đọc sheet đầu của file Excel thành các dòng KPI; chưa lưu gì. */
export function kpiReadExcel(bytes: Uint8Array): { rows: KpiImportRow[]; unmatched: number } {
  let matrix: string[][];
  try {
    matrix = readFirstSheet(bytes);
  } catch {
    throw new ValidationError('Không đọc được file Excel, vui lòng dùng file mẫu');
  }
  const out = kpiImportRows(matrix);
  if (out.rows.length === 0) throw new ValidationError('File không có dòng dữ liệu');
  if (out.rows.length > MAX_ROWS_PER_SUBMIT) throw new ValidationError(`Tối đa ${MAX_ROWS_PER_SUBMIT} dòng mỗi file`);
  return out;
}

/** File mẫu: sheet Báo cáo (một dòng ví dụ) và sheet Danh mục (giá trị hợp lệ của Kênh, Phân loại). */
export function kpiExcelTemplate(): { fileName: 'KPI-mau-bao-cao.xlsx'; bytes: Uint8Array } {
  const e = KPI_TEMPLATE_EXAMPLE;
  const n = Math.max(KENH.length, PHAN_LOAI.length);
  return {
    fileName: 'KPI-mau-bao-cao.xlsx',
    bytes: buildTableWorkbook([
      { name: 'Báo cáo', header: HEADER, rows: [[e.ticket, e.kenh, e.phanLoai, e.noiDung]], widths: [18, 26, 24, 50] },
      {
        name: 'Danh mục',
        header: [HEADER[1]!, HEADER[2]!],
        rows: Array.from({ length: n }, (_, i) => [KENH[i] ?? '', PHAN_LOAI[i] ?? '']),
        widths: [26, 24],
      },
    ]),
  };
}
