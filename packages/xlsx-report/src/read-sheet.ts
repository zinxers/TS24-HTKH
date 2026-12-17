import { strFromU8, unzipSync } from 'fflate';

const MAX_ENTRY = 50_000_000;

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

/** Nối mọi `<t>` trong một đoạn XML (hỗ trợ rich text). */
function joinText(xml: string): string {
  return [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1]!)).join('');
}

/** "AB" -> 27 (0-based). */
function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

/** Với mỗi style `s`: độ dài đệm 0 nếu định dạng số tùy chỉnh chỉ gồm ký tự 0 (vd 0000000000), ngược lại 0. */
function zeroPads(styles: string | undefined): number[] {
  if (!styles) return [];
  const pad = new Map<string, number>();
  for (const m of styles.matchAll(/<numFmt\b[^>]*>/g)) {
    const id = /\bnumFmtId="(\d+)"/.exec(m[0])?.[1];
    const code = /\bformatCode="(0+)"/.exec(m[0])?.[1];
    if (id && code) pad.set(id, code.length);
  }
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '';
  return [...xfs.matchAll(/<xf\b[^>]*>/g)].map((m) => pad.get(/\bnumFmtId="(\d+)"/.exec(m[0])?.[1] ?? '') ?? 0);
}

type Book = { text: (name: string) => string | undefined; workbook: string; rels: string; shared: string[]; pads: number[] };

function openBook(bytes: Uint8Array): Book {
  // chỉ giải nén phần cần đọc; một mục hay tổng các mục cần đọc khai báo > 50 MB là từ chối (chống zip bomb)
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (f.originalSize > MAX_ENTRY) throw new Error('Mục trong file quá lớn');
      const keep = /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/.test(f.name);
      if (keep && (total += f.originalSize) > MAX_ENTRY) throw new Error('Nội dung file quá lớn');
      return keep;
    },
  });
  const text = (name: string): string | undefined => (files[name] ? strFromU8(files[name]) : undefined);
  const workbook = text('xl/workbook.xml');
  const rels = text('xl/_rels/workbook.xml.rels');
  if (!workbook || !rels) throw new Error('Không phải file xlsx');
  const sst = text('xl/sharedStrings.xml');
  const shared = sst ? [...sst.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => joinText(m[1]!)) : [];
  return { text, workbook, rels, shared, pads: zeroPads(text('xl/styles.xml')) };
}

/** null khi đích không nằm trong worksheets/ (chartsheet...): không có dữ liệu ô để đọc. */
function sheetByRid(book: Book, rid: string): string[][] | null {
  const target = [...book.rels.matchAll(/<Relationship\b[^>]*>/g)]
    .map((m) => m[0])
    .find((tag) => new RegExp(`\\bId="${rid}"`).test(tag))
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
  const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(book.workbook)?.[1];
  if (!rid) throw new Error('Không có sheet');
  const rows = sheetByRid(book, rid);
  if (!rows) throw new Error('Không tìm thấy sheet');
  return rows;
}

/** Đọc mọi sheet của xlsx, khóa là tên tab; mỗi giá trị là ma trận như `readFirstSheet`. */
export function readSheets(bytes: Uint8Array): Record<string, string[][]> {
  const book = openBook(bytes);
  const out: Record<string, string[][]> = {};
  for (const m of book.workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = /\bname="([^"]*)"/.exec(m[0])?.[1];
    const rid = /\br:id="([^"]+)"/.exec(m[0])?.[1];
    if (name === undefined) continue;
    if (!rid) throw new Error(`Tab "${unescapeXml(name)}" không có liên kết tới sheet`);
    const rows = sheetByRid(book, rid);
    if (rows) out[unescapeXml(name)] = rows;
  }
  return out;
}

function parseSheet(sheet: string, shared: string[], pads: number[]): string[][] {
  const rows: string[][] = [];
  for (const m of sheet.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const attrs = m[1]!;
    const ref = /\br="([A-Z]+)(\d+)"/.exec(attrs);
    if (!ref) continue;
    const body = m[2] ?? '';
    const t = /\bt="([^"]*)"/.exec(attrs)?.[1];
    let value: string;
    if (t === 'inlineStr') value = joinText(body);
    else {
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      value = v === undefined ? '' : t === 's' ? (shared[Number(v)] ?? '') : unescapeXml(v);
      // shortcut: chỉ áp định dạng toàn số 0 cho số nguyên; định dạng khác (ngày, thập phân) giữ nguyên <v>
      const pad = t === undefined || t === 'n' ? (pads[Number(/\bs="(\d+)"/.exec(attrs)?.[1])] ?? 0) : 0;
      if (pad && /^\d+$/.test(value)) value = value.padStart(pad, '0');
    }
    const row = (rows[Number(ref[2]) - 1] ??= []);
    row[colIndex(ref[1]!)] = value;
  }
  // điền ô thiếu bằng ''
  return Array.from(rows, (r) => Array.from(r ?? [], (c) => c ?? ''));
}
