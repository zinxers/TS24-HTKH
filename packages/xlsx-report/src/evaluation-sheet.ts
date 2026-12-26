// File "Bảng đánh giá nhân viên" hằng tháng (spec docs/specs/danh-gia-nhan-vien.md).
// Dựng sheet 1 bằng code trên style của mẫu danh-gia-nhan-vien.xlsx; chữ cố định lấy nguyên văn mẫu gốc.
import {
  type ApprovedEvaluation,
  type ApprovedRow,
  averageScores,
  EMPTY_SCORES,
  gradeOf,
  SCORE_GROUPS,
  type Scores,
  sumScores,
  type YearMonth,
} from '@ts24-htkh/shared';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import {
  GROUP_COL,
  GROUP_HEADERS,
  GROUP_HEADER_STYLE,
  HEADERS,
  HEADER_STYLE,
  HEAD_STYLE,
  MANAGER_STYLE,
  ROLE_TEXT,
  RULES,
  RULE_HEADERS,
  SCORE_COL,
  STAFF_STYLE,
  VALIDATIONS,
} from './evaluation-layout';
import { colName, SheetBuilder } from './sheet-builder';

const SHEET = 'xl/worksheets/sheet1.xml';
const LAST_COL = 17; // R
const LINE_PT = 15;
/** Giới hạn chiều cao dòng của Excel. */
const MAX_ROW_PT = 409;
/** Số ký tự ước tính trên một dòng của cột R (rộng 113). */
const WORK_CHARS = 110;

const monthParts = (month: YearMonth) => ({ year: month.slice(0, 4), mm: month.slice(5, 7) });

export function evaluationFileName(month: YearMonth): string {
  const { year, mm } = monthParts(month);
  return `HTKH - Bảng đánh giá NV Tháng ${mm} ${year}.xlsx`;
}

/** Dòng cao theo chữ cột R; đếm ký tự, không đo font thật. */
function rowHeight(work: string): number {
  const lines = work.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / WORK_CHARS)), 0);
  return Math.min(MAX_ROW_PT, Math.max(2 * LINE_PT, LINE_PT * lines));
}

/** Style cho các cột [from..to] chưa có chữ. */
function blanks(b: SheetBuilder, r: number, from: number, styles: number[]): void {
  styles.forEach((s, i) => b.blank(`${colName(from + i)}${r}`, s));
}

function header(b: SheetBuilder, month: YearMonth): void {
  const { year, mm } = monthParts(month);
  const banner = (r: number, s: number, text: string, ht: number) => {
    b.text(`A${r}`, s, text);
    blanks(b, r, 1, [...Array<number>(LAST_COL - 1).fill(60), 61]);
    b.row(r, ht);
    b.merges.push(`A${r}:R${r}`);
  };
  banner(1, 59, 'BẢNG ĐÁNH GIÁ NHÂN VIÊN PHÒNG HỖ TRỢ KHÁCH HÀNG (KPI HELPDESK)', 24);
  banner(2, 62, `Tháng đánh giá: ${mm}/${year} | Bộ phận: Hỗ trợ Khách hàng`, 15.75);
  for (const [from, to, text] of GROUP_HEADERS) {
    b.text(`${colName(from)}3`, GROUP_HEADER_STYLE[from]!, text);
    blanks(b, 3, from + 1, GROUP_HEADER_STYLE.slice(from + 1, to + 1));
    b.merges.push(`${colName(from)}3:${colName(to)}3`);
  }
  b.row(3, 30);
  HEADERS.forEach((h, i) => b.text(`${colName(i)}4`, HEADER_STYLE[i]!, h));
  b.row(4, 51);
}

/** Một dòng người. `avgRow` có giá trị: dòng Trưởng phòng, điểm trỏ tới dòng trung bình. */
function personRow(b: SheetBuilder, r: number, stt: number, p: ApprovedRow, scores: Scores, styles: number[], avgRow?: number): void {
  const total = sumScores(scores);
  const grade = gradeOf(total, avgRow === undefined && p.surplus);
  b.num(`A${r}`, styles[0]!, stt);
  if (p.employeeCode) b.text(`B${r}`, styles[1]!, p.employeeCode);
  else b.blank(`B${r}`, styles[1]!);
  b.text(`C${r}`, styles[2]!, p.fullName);
  b.text(`D${r}`, styles[3]!, avgRow === undefined ? ROLE_TEXT[p.role] : ROLE_TEXT.head);
  let col = 4;
  SCORE_GROUPS.forEach((g, gi) => {
    for (const k of g.keys) {
      const c = SCORE_COL[k];
      b.num(`${c}${r}`, styles[col++]!, scores[k] ?? 0, avgRow === undefined ? undefined : `${c}${avgRow}`);
    }
    b.num(`${GROUP_COL[gi]}${r}`, styles[col++]!, sumScores(scores, g.keys), g.keys.map((k) => `${SCORE_COL[k]}${r}`).join('+'));
  });
  b.num(`P${r}`, styles[15]!, total, GROUP_COL.map((c) => `${c}${r}`).join('+'));
  // Công thức của mẫu không trả được Loại C (người chấm chọn) nên ghi chữ.
  if (grade === 'C') b.text(`Q${r}`, styles[16]!, 'Loại C');
  else b.str(`Q${r}`, styles[16]!, `IF(P${r}>=85, "Loại A", IF(P${r}>=70, "Loại B", "Loại D"))`, `Loại ${grade}`);
  b.text(`R${r}`, styles[17]!, p.work);
  b.row(r, rowHeight(p.work));
}

function averageRow(b: SheetBuilder, r: number, avg: Scores): void {
  b.text(`A${r}`, 76, 'TRUNG BÌNH PHÒNG');
  blanks(b, r, 1, [77, 77, 78]);
  const cell = (c: string, v: number) => b.num(`${c}${r}`, 46, v, `AVERAGE(${c}7:${c}${r - 1})`);
  SCORE_GROUPS.forEach((g, i) => {
    for (const k of g.keys) cell(SCORE_COL[k], avg[k] ?? 0);
    cell(GROUP_COL[i]!, sumScores(avg, g.keys));
  });
  cell('P', sumScores(avg));
  blanks(b, r, 16, [47, 48]);
  b.row(r, 24);
  b.merges.push(`A${r}:D${r}`);
}

/** Bảng quy chuẩn xếp loại và chỗ ký, bắt đầu ở dòng `r`. */
function footer(b: SheetBuilder, r: number): void {
  b.row(r - 2, 15.75);
  b.row(r - 1, 15.75);
  b.text(`A${r}`, 79, 'BẢNG QUY CHUẨN XẾP LOẠI ĐÁNH GIÁ');
  blanks(b, r, 1, [72, 72, 72, 72]);
  b.text(`O${r}`, 80, 'Người lập đánh giá');
  b.blank(`P${r}`, 72);
  b.row(r, 15.75);
  RULE_HEADERS.forEach((h, i) => b.text(`${colName(i)}${r + 1}`, i === 3 ? 81 : 49, h));
  blanks(b, r + 1, 4, [57, 57, 58]);
  b.text(`O${r + 1}`, 71, 'TP. Hỗ Trợ Khách Hàng');
  b.blank(`P${r + 1}`, 72);
  b.row(r + 1, 28.5);
  b.merges.push(`A${r}:E${r}`, `O${r}:P${r}`, `D${r + 1}:G${r + 1}`, `O${r + 1}:P${r + 1}`);
  RULES.forEach(([ht, styleC, texts], i) => {
    const row = r + 2 + i;
    texts.forEach((t, c) => b.text(`${colName(c)}${row}`, [50, 51, styleC, 56][c]!, t));
    blanks(b, row, 4, [57, 57, 58]);
    b.row(row, ht);
    b.merges.push(`D${row}:G${row}`);
  });
}

function validations(ranges: [number, number][]): string {
  const items = VALIDATIONS.map(({ max, prompt, blocks }) => {
    const sqref = ranges
      .flatMap(([a, z]) => blocks.map(([c, d]) => (a === z && c === d ? `${c}${a}` : `${c}${a}:${d}${z}`)))
      .join(' ');
    return `<dataValidation type="decimal" allowBlank="1" showInputMessage="1" showErrorMessage="1" prompt="${prompt}" sqref="${sqref}"><formula1>0</formula1><formula2>${max}</formula2></dataValidation>`;
  });
  return `<dataValidations count="${items.length}">${items.join('')}</dataValidations>`;
}

function sheetXml(xml: string, d: ApprovedEvaluation): string {
  const teams = d.teams
    .map((t, i) => ({ title: `NHÓM ${i + 1} (${t.name})`, rows: t.rows.filter((p) => !p.excluded) }))
    .filter((t) => t.rows.length);
  const people = teams.flatMap((t) => t.rows);
  const avg = averageScores(people.map((p) => p.scores)) ?? EMPTY_SCORES;
  const avgRow = 6 + teams.length + people.length;

  const b = new SheetBuilder();
  header(b, d.month);
  personRow(b, 5, 1, d.head, avg, HEAD_STYLE, avgRow);
  const ranges: [number, number][] = [];
  let r = 6;
  let stt = 2;
  for (const t of teams) {
    blanks(b, r, 0, [29, 30, 12, 13]);
    b.text(`E${r}`, 74, t.title);
    blanks(b, r, 5, [...Array<number>(11).fill(57), 75, 42]);
    b.row(r, 21.75);
    b.merges.push(`E${r}:Q${r}`);
    ranges.push([r + 1, r + t.rows.length]);
    r++;
    for (const p of t.rows) personRow(b, r++, stt++, p, p.scores, p.role === 'staff' ? STAFF_STYLE : MANAGER_STYLE);
  }
  averageRow(b, avgRow, avg);
  footer(b, avgRow + 3);
  return b
    .apply(xml, `A1:R${avgRow + 8}`)
    .replace(/<dataValidations[\s\S]*?<\/dataValidations>/, () => validations(ranges));
}

/** Điền mẫu danh-gia-nhan-vien.xlsx bằng bản đã duyệt; sheet hướng dẫn giữ nguyên. */
export function evaluationWorkbook(template: Uint8Array, d: ApprovedEvaluation): Uint8Array {
  const files = unzipSync(template);
  const sheet = files[SHEET];
  if (!sheet) throw new Error(`Không thấy ${SHEET} trong file mẫu`);
  files[SHEET] = strToU8(sheetXml(strFromU8(sheet), d));
  return zipSync(files, { level: 6 });
}
