import { KENH, KPI_TEMPLATE_EXAMPLE, PHAN_LOAI, type Kenh, type PhanLoai } from './kpi';
import { ts24Fold } from './ts24/ticket';

export interface KpiImportRow {
  ticket: string;
  kenh: Kenh | '';
  phanLoai: PhanLoai | '';
  noiDung: string;
}

const norm = (s: unknown): string =>
  ts24Fold(String(s ?? '')).replace(/\s+/g, ' ').trim().replace(/\.$/, '').trim();

/** TSV -> ma trận; ô trong ngoặc kép có thể chứa tab, xuống dòng và "". Bỏ dòng trống cuối. */
export function parsePastedTable(text: string): string[][] {
  let s = String(text ?? '');
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQ = false;
  let atStart = true;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (inQ) {
      if (ch !== '"') cell += ch;
      else if (s[i + 1] === '"') {
        cell += '"';
        i++;
      }
      else inQ = false;
      continue;
    }
    if (ch === '"' && atStart) {
      inQ = true;
      atStart = false;
    } else if (ch === '\t') {
      row.push(cell);
      cell = '';
      atStart = true;
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      atStart = true;
    } else {
      cell += ch;
      atStart = false;
    }
  }
  if (cell !== '' || row.length) rows.push([...row, cell]);
  while (rows.length && rows[rows.length - 1]!.every((c) => !c.trim())) rows.pop();
  return rows;
}

const FIELDS = ['ticket', 'kenh', 'phanLoai', 'noiDung'] as const;
const HEADERS: Record<(typeof FIELDS)[number], string[]> = {
  ticket: ['ticket number', 'ticket', 'so ticket', 'ma ticket'],
  kenh: ['kenh - tinh trang', 'kenh', 'tinh trang'],
  phanLoai: ['phan loai ticket', 'phan loai'],
  noiDung: ['noi dung ho tro', 'noi dung'],
};

function matchOne<T extends string>(list: readonly T[], v: string): T | '' {
  const n = norm(v);
  return list.find((x) => norm(x) === n) ?? '';
}

export function kpiImportRows(matrix: string[][]): { rows: KpiImportRow[]; unmatched: number } {
  const first = (matrix[0] ?? []).map(norm);
  const found = FIELDS.map((f) => first.findIndex((c) => HEADERS[f].includes(c)));
  const hasHeader = found.filter((i) => i >= 0).length >= 2;
  const index = hasHeader ? found : [0, 1, 2, 3];
  const exTicket = norm(KPI_TEMPLATE_EXAMPLE.ticket);
  const exNoiDung = norm(KPI_TEMPLATE_EXAMPLE.noiDung);
  const rows: KpiImportRow[] = [];
  let unmatched = 0;
  for (const line of matrix.slice(hasHeader ? 1 : 0)) {
    const [ticket = '', kenhRaw = '', plRaw = '', noiDung = ''] = index.map((c) =>
      c >= 0 ? String(line[c] ?? '').trim() : '',
    );
    if (!ticket && !kenhRaw && !plRaw && !noiDung) continue;
    if (norm(ticket) === exTicket && norm(noiDung) === exNoiDung) continue;
    const kenh = matchOne(KENH, kenhRaw);
    const phanLoai = matchOne(PHAN_LOAI, plRaw);
    if ((kenhRaw && !kenh) || (plRaw && !phanLoai)) unmatched++;
    rows.push({ ticket, kenh, phanLoai, noiDung });
  }
  return { rows, unmatched };
}
