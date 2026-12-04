// File "Đăng ký lịch làm việc năm" trình CEO (spec docs/superpowers/specs/2026-12-04-ke-hoach-nam-design.md).
// Dựng sheet bằng code trên style của mẫu ke-hoach-nam.xlsx; chữ cố định lấy nguyên văn mẫu gốc.
import type { YearPlanRow } from '@ts24-htkh/shared';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { SheetBuilder } from './sheet-builder';

const TEMPLATE_SHEET = 'Kế hoạch Lịch làm việc 2027';
const COLS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
const FIELDS = ['month', 'peak', 'offer', 'staff', 'lead', 'note'] as const;

const SECTION_I = 'I. NGUYÊN TẮC BỐ TRÍ NHÂN SỰ';
const RULES = [
  '• Bố trí 50% nhân sự trực sáng thứ Bảy (08:00–12:00); nghỉ bù chiều thứ Sáu liền trước (13:00–17:00).',
  '• Đề xuất: nếu thứ Sáu rơi vào kỳ cao điểm và kỳ nghỉ lễ, phân bổ OFF CHIỀU bù vào các ngày không cao điểm trong cùng tuần T3-T5, đảm bảo đủ nguồn lực.',
  '• Đảm bảo 40 giờ/tuần, luân phiên công bằng; có ít nhất 01 Trưởng phòng hoặc Phó Trưởng phòng làm việc trong từng buổi.',
];
const HEADERS = ['Tháng', 'Thời gian cao điểm', 'Phương án nghỉ bù', 'Bố trí nhân sự', 'Bố trí lãnh đạo phòng', 'Ghi chú'];
const NOTE =
  'Lưu ý: Ngày lễ lấy theo danh sách ngày lễ đã nhập trong hệ thống; cần xác nhận trước khi trình. Các tuần không liệt kê áp dụng quy định chung.';
const SECTION_III = 'III. NỘI DUNG TRÌNH PHÊ DUYỆT';
const SUBMIT =
  'Kính trình CEO phê duyệt kế hoạch trực và phương án nghỉ bù linh hoạt trong giai đoạn cao điểm. Trưởng phòng lập lịch chi tiết, trình Giám đốc TT DVKH phê duyệt và gửi Phòng Nhân sự quản lý chấm công.';

export const yearPlanFileName = (year: number): string => `Ke-hoach-lich-lam-viec-${year}.xlsx`;

/** Dòng chữ gộp A:F (chữ ở A, B–F trống cùng style). */
function banner(b: SheetBuilder, r: number, s: number, text: string, ht: number): void {
  b.text(`A${r}`, s, text);
  for (const c of COLS.slice(1)) b.blank(`${c}${r}`, s);
  b.row(r, ht);
  b.merges.push(`A${r}:F${r}`);
}

function empty(b: SheetBuilder, r: number, ht?: number): void {
  for (const c of COLS) b.blank(`${c}${r}`, 1);
  b.row(r, ht);
}

function sheetXml(xml: string, year: number, rows: YearPlanRow[]): string {
  const b = new SheetBuilder();
  banner(b, 1, 12, `ĐĂNG KÝ LỊCH LÀM VIỆC NĂM ${year} – P. HTKH`, 32.1);
  banner(b, 2, 10, SECTION_I, 23.1);
  RULES.forEach((t, i) => banner(b, 3 + i, 11, t, 24.95));
  empty(b, 6);
  banner(b, 7, 10, `II. KẾ HOẠCH ĐĂNG KÝ 12 THÁNG NĂM ${year}`, 23.1);
  HEADERS.forEach((h, i) => b.text(`${COLS[i]}8`, 2, h));
  b.row(8, 32.1);
  rows.forEach((row, k) => {
    const r = 9 + k;
    const [sa, sb] = k % 2 === 0 ? [3, 8] : [5, 7];
    FIELDS.forEach((f, i) => b.text(`${COLS[i]}${r}`, i === 0 ? sa : sb, row[f]));
    b.row(r, 39);
  });
  const L = 9 + rows.length;
  banner(b, L, 11, NOTE, 24.95);
  empty(b, L + 1);
  banner(b, L + 2, 10, SECTION_III, 23.1);
  banner(b, L + 3, 11, SUBMIT, 24.95);
  empty(b, L + 4);
  b.text(`B${L + 5}`, 9, 'CEO phê duyệt');
  b.text(`D${L + 5}`, 13, 'Phòng Nhân sự');
  b.text(`E${L + 5}`, 13, 'Trưởng phòng HTKH');
  b.blank(`F${L + 5}`, 9);
  b.row(L + 5);
  for (let r = L + 6; r <= L + 8; r++) empty(b, r, 18);
  return b.apply(xml, `A1:F${L + 8}`);
}

/** Điền mẫu ke-hoach-nam.xlsx: đổi tên sheet theo năm, dựng lại toàn bộ sheetData. */
export function yearPlanWorkbook(template: Uint8Array, year: number, rows: YearPlanRow[]): Uint8Array {
  const files = unzipSync(template);
  const read = (p: string) => {
    const f = files[p];
    if (!f) throw new Error(`Không thấy ${p} trong file mẫu`);
    return strFromU8(f);
  };
  const name = `Kế hoạch Lịch làm việc ${year}`;
  files['xl/workbook.xml'] = strToU8(read('xl/workbook.xml').replace(`name="${TEMPLATE_SHEET}"`, `name="${name}"`));
  if (files['docProps/app.xml'])
    files['docProps/app.xml'] = strToU8(read('docProps/app.xml').replace(TEMPLATE_SHEET, name));
  files['xl/worksheets/sheet1.xml'] = strToU8(sheetXml(read('xl/worksheets/sheet1.xml'), year, rows));
  return zipSync(files, { level: 6 });
}
