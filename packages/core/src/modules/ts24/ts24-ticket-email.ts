import { readFirstSheet } from '@ts24-htkh/xlsx-report';
import {
  TS24_NAME_ONLY_MSG,
  TS24_PARALLEL,
  ts24Company,
  ts24EmailSheetRows,
  ts24MailMatch,
  ts24MstQuery,
  type Ts24EmailExcelRow,
  type Ts24PartnerCand,
} from '@ts24-htkh/shared';
import { ValidationError } from '../../errors';

export const TS24_PARTNER_FIELDS = ['name', 'vat', 'email', 'is_company', 'parent_id'];

type Call = (cond: unknown[], limit: number) => Promise<Ts24PartnerCand[]>;
export type Ts24Found = { cands: Ts24PartnerCand[]; byVat: boolean };
type FindPartners = (msts: string[]) => Promise<Ts24Found[]>;

/** Tra khách theo MST: `vat in` một lần, MST nào không có thì tìm theo tên (nhóm TS24_PARALLEL). Kết quả cùng thứ tự `msts`. */
export async function ts24FindPartners(call: Call, msts: string[]): Promise<Ts24Found[]> {
  const queries = msts.map(ts24MstQuery);
  const byVat = await call(['vat', 'in', queries], 20 * queries.length);
  const out: Ts24Found[] = [];
  // Tìm theo tên theo nhóm TS24_PARALLEL, tránh bắn tới 200 lệnh Odoo cùng lúc.
  for (let i = 0; i < queries.length; i += TS24_PARALLEL) {
    const group = queries.slice(i, i + TS24_PARALLEL).map(async (q): Promise<Ts24Found> => {
      const hit = byVat.filter((p) => p.vat === q);
      return hit.length ? { cands: hit, byVat: true } : { cands: await call(['name', 'ilike', q], 20), byVat: false };
    });
    out.push(...(await Promise.all(group)));
  }
  return out;
}

/** Đọc file Excel Email: kiểm dòng, tra khách và liên hệ một lần cho mỗi MST hợp lệ. Chưa tạo gì trên TS24. */
export async function ts24ReadEmailExcel(bytes: Uint8Array, find: FindPartners): Promise<{ rows: Ts24EmailExcelRow[] }> {
  let matrix: string[][];
  try {
    matrix = readFirstSheet(bytes);
  } catch {
    throw new ValidationError('Không đọc được file Excel, vui lòng kiểm tra lại');
  }
  const parsed = ts24EmailSheetRows(matrix);
  if ('error' in parsed) throw new ValidationError(parsed.error);
  if (parsed.length === 0) throw new ValidationError('File không có dòng dữ liệu');

  const msts = [...new Set(parsed.filter((r) => !r.error).map((r) => r.mst))];
  const found = new Map<string, Ts24Found>();
  if (msts.length) (await find(msts)).forEach((f, i) => found.set(msts[i]!, f));

  return {
    rows: parsed.map((r): Ts24EmailExcelRow => {
      const base = { ...r, company: null, contact: null, newContact: false, lookupError: '' };
      if (r.error) return base;
      const f = found.get(r.mst);
      if (!f?.cands.length) return { ...base, lookupError: `Không tìm thấy khách hàng có MST ${r.mst}` };
      const co = ts24Company(f.cands);
      const company = co ? { name: co.name, vat: co.vat } : null;
      const hit = ts24MailMatch(f.cands, r.email);
      if (hit) return { ...base, company, contact: hit.name };
      if (!f.byVat) return { ...base, company, lookupError: TS24_NAME_ONLY_MSG };
      return { ...base, company, newContact: true };
    }),
  };
}
