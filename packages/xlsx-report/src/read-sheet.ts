import { strFromU8 } from 'fflate';
import { openZip } from './unzip';

const MAX_BYTES = 20_000_000; // tổng các mục phải đọc, sau giải nén
const MAX_CELL = 32_767; // trần của Excel
const MAX_TEXT = 5_000_000; // tổng ký tự trong ma trận: một chuỗi chung có thể lặp ở rất nhiều ô
// Ma trận được dựng đặc theo vị trí ô: một ô ở rất xa làm hết bộ nhớ dù file chỉ vài trăm byte.
// shortcut: đọc tối đa 10.000 dòng và 100 cột; nâng khi có file nhập cần nhiều hơn (hiện tối đa 500 dòng, 4 cột).
const MAX_ROWS = 10_000;
const MAX_COLS = 100;

function unescapeXml(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * Lần lượt các thẻ `<name …>` cùng cấp; body = '' khi thẻ tự đóng. Một lượt indexOf, không quay lui:
 * thiếu `>` hay thẻ đóng thì dừng hẳn.
 */
function* elements(xml: string, name: string): Generator<{ attrs: string; body: string }> {
  const open = `<${name}`;
  const close = `</${name}>`;
  let at = 0;
  while ((at = xml.indexOf(open, at)) >= 0) {
    at += open.length;
    if (!/[\s/>]/.test(xml.charAt(at))) continue; // thẻ khác có tên dài hơn, vd <col> khi tìm <c>
    const gt = xml.indexOf('>', at);
    if (gt < 0) return;
    if (xml[gt - 1] === '/') {
      yield { attrs: xml.slice(at, gt - 1), body: '' };
      at = gt + 1;
      continue;
    }
    const end = xml.indexOf(close, gt);
    if (end < 0) return;
    yield { attrs: xml.slice(at, gt), body: xml.slice(gt + 1, end) };
    at = end + close.length;
  }
}

/** Nội dung thẻ đầu tiên tên này, '' khi không có. */
function firstBody(xml: string, name: string): string {
  for (const { body } of elements(xml, name)) return body;
  return '';
}

/** Nối mọi `<t>` trong một đoạn XML (hỗ trợ rich text). */
function joinText(xml: string): string {
  return Array.from(elements(xml, 't'), ({ body }) => unescapeXml(body)).join('');
}

/** "AB" -> 27 (0-based). */
function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

/** Với mỗi style `s`: độ dài đệm 0 nếu định dạng số tùy chỉnh chỉ gồm tối đa 20 ký tự 0 (vd 0000000000), ngược lại 0. */
function zeroPads(styles: string | undefined): number[] {
  if (!styles) return [];
  const pad = new Map<string, number>();
  for (const { attrs } of elements(styles, 'numFmt')) {
    const id = /\bnumFmtId="(\d+)"/.exec(attrs)?.[1];
    const code = /\bformatCode="(0{1,20})"/.exec(attrs)?.[1];
    if (id && code) pad.set(id, code.length);
  }
  return Array.from(
    elements(firstBody(styles, 'cellXfs'), 'xf'),
    ({ attrs }) => pad.get(/\bnumFmtId="(\d+)"/.exec(attrs)?.[1] ?? '') ?? 0,
  );
}

type Book = { text: (name: string) => string | undefined; workbook: string; rels: string; shared: string[]; pads: number[] };

function openBook(bytes: Uint8Array): Book {
  const read = openZip(bytes, MAX_BYTES);
  const text = (name: string): string | undefined => {
    const data = read(name);
    return data && strFromU8(data);
  };
  const workbook = text('xl/workbook.xml');
  const rels = text('xl/_rels/workbook.xml.rels');
  if (!workbook || !rels) throw new Error('Không phải file xlsx');
  const sst = text('xl/sharedStrings.xml');
  const shared = sst ? Array.from(elements(sst, 'si'), ({ body }) => joinText(body)) : [];
  return { text, workbook, rels, shared, pads: zeroPads(text('xl/styles.xml')) };
}

/** null khi đích không nằm trong worksheets/ (chartsheet...): không có dữ liệu ô để đọc. */
function sheetByRid(book: Book, rid: string): string[][] | null {
  const target = Array.from(elements(book.rels, 'Relationship'), ({ attrs }) => attrs)
    .find((attrs) => /\bId="([^"]+)"/.exec(attrs)?.[1] === rid)
    ?.match(/\bTarget="([^"]+)"/)?.[1];
  if (!target) throw new Error('Không tìm thấy sheet');
  const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
  if (!path.startsWith('xl/worksheets/')) return null;
  const xml = book.text(path);
  if (!xml) throw new Error('Không tìm thấy sheet');
  return parseSheet(xml, book.shared, book.pads);
}

/** Đọc sheet đầu của xlsx thành ma trận chuỗi (dòng 1 = index 0, cột A = index 0, ô thiếu = ''). */
export function readFirstSheet(bytes: Uint8Array): string[][] {
  const book = openBook(bytes);
  const rid = Array.from(elements(book.workbook, 'sheet'), ({ attrs }) => /\br:id="([^"]+)"/.exec(attrs)?.[1]).find(Boolean);
  if (!rid) throw new Error('Không có sheet');
  const rows = sheetByRid(book, rid);
  if (!rows) throw new Error('Không tìm thấy sheet');
  return rows;
}

function parseSheet(sheet: string, shared: string[], pads: number[]): string[][] {
  const rows: string[][] = [];
  let total = 0;
  for (const { attrs, body } of elements(sheet, 'c')) {
    const ref = /\br="([A-Z]+)(\d+)"/.exec(attrs);
    if (!ref) continue;
    const t = /\bt="([^"]*)"/.exec(attrs)?.[1];
    let value: string;
    if (t === 'inlineStr') value = joinText(body);
    else {
      const v = firstBody(body, 'v');
      value = v === '' ? '' : t === 's' ? (shared[Number(v)] ?? '') : unescapeXml(v);
      // shortcut: chỉ áp định dạng toàn số 0 cho số nguyên; định dạng khác (ngày, thập phân) giữ nguyên <v>
      const pad = t === undefined || t === 'n' ? (pads[Number(/\bs="(\d+)"/.exec(attrs)?.[1])] ?? 0) : 0;
      if (pad && /^\d+$/.test(value)) value = value.padStart(pad, '0');
    }
    const col = colIndex(ref[1]!);
    if (!value || col >= MAX_COLS) continue; // ô trống (chỉ có định dạng) và cột quá xa không chiếm chỗ
    const line = Number(ref[2]);
    if (line > MAX_ROWS) throw new Error('File có quá nhiều dòng');
    if (value.length > MAX_CELL) throw new Error('Ô có nội dung quá dài');
    if ((total += value.length) > MAX_TEXT) throw new Error('Nội dung file quá lớn');
    const row = (rows[line - 1] ??= []);
    row[col] = value;
  }
  // điền ô thiếu bằng ''
  return Array.from(rows, (r) => Array.from(r ?? [], (c) => c ?? ''));
}
