import { strFromU8, unzipSync } from 'fflate';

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

/** Đọc sheet đầu của xlsx thành ma trận chuỗi (dòng 1 = index 0, cột A = index 0, ô thiếu = ''). */
export function readFirstSheet(bytes: Uint8Array): string[][] {
  const files = unzipSync(bytes);
  const text = (name: string): string | undefined => (files[name] ? strFromU8(files[name]) : undefined);

  const workbook = text('xl/workbook.xml');
  const rels = text('xl/_rels/workbook.xml.rels');
  if (!workbook || !rels) throw new Error('Không phải file xlsx');
  const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(workbook)?.[1];
  if (!rid) throw new Error('Không có sheet');
  const target = [...rels.matchAll(/<Relationship\b[^>]*>/g)]
    .map((m) => m[0])
    .find((tag) => new RegExp(`\\bId="${rid}"`).test(tag))
    ?.match(/\bTarget="([^"]+)"/)?.[1];
  if (!target) throw new Error('Không tìm thấy sheet');
  const sheet = text(target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  if (!sheet) throw new Error('Không tìm thấy sheet');

  const sst = text('xl/sharedStrings.xml');
  const shared = sst ? [...sst.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => joinText(m[1]!)) : [];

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
      // shortcut: ô số lấy nguyên <v>, không áp định dạng số (vd 0000000000); cần thì đọc styles.xml
      value = v === undefined ? '' : t === 's' ? (shared[Number(v)] ?? '') : unescapeXml(v);
    }
    const row = (rows[Number(ref[2]) - 1] ??= []);
    row[colIndex(ref[1]!)] = value;
  }
  // điền ô thiếu bằng ''
  return Array.from(rows, (r) => Array.from(r ?? [], (c) => c ?? ''));
}
