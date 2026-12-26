import { readFirstSheet } from '@ts24-htkh/xlsx-report';
import {
  TS24_MAIL_UNSURE_MSG,
  TS24_NAME_ONLY_MSG,
  TS24_PARALLEL,
  TS24_PARTNER_MAX,
  ts24Company,
  ts24EmailSheetRows,
  ts24MailBody,
  ts24MailMatch,
  ts24MstQuery,
  type CurrentUser,
  type Ts24CreateEmailInput,
  type Ts24EmailExcelRow,
  type Ts24PartnerCand,
} from '@ts24-htkh/shared';
import { Ts24ConnError, ValidationError } from '../../errors';
import type { OdooClient } from '../../integrations/ts24/odoo-client';
import type { AuditStore, Ts24TicketStore } from '../../unit-of-work';
import { WARN_NAME, msgOf, ts24CreateTicket, ts24WriteClose, type OdooCall } from './ts24-ticket-create';

export const TS24_PARTNER_FIELDS = ['name', 'vat', 'email', 'is_company', 'parent_id'];

type Call = (cond: unknown[], limit: number) => Promise<Ts24PartnerCand[]>;
export type Ts24Found = { cands: Ts24PartnerCand[]; byVat: boolean };
type FindPartners = (msts: string[]) => Promise<Ts24Found[]>;
type RecentEmails = (since: Date) => Promise<{ mst: string; title: string }[]>;
const RESEND_MS = 7 * 86_400_000;
const sentKey = (r: { mst: string; title: string }) => `${r.mst}|${r.title}`;

/** Tra khách theo MST: `vat in` một lần, MST nào không có thì tìm theo tên (nhóm TS24_PARALLEL). Kết quả cùng thứ tự `msts`. */
export async function ts24FindPartners(call: Call, msts: string[]): Promise<Ts24Found[]> {
  const queries = msts.map(ts24MstQuery);
  const limit = TS24_PARTNER_MAX * queries.length;
  const byVat = await call(['vat', 'in', queries], limit);
  // Đầy giới hạn chung thì có MST bị cắt mất khách: tra lại từng MST.
  const cut = queries.length > 1 && byVat.length >= limit;
  const out: Ts24Found[] = [];
  // Tra từng MST theo nhóm TS24_PARALLEL, tránh bắn tới 200 lệnh Odoo cùng lúc.
  for (let i = 0; i < queries.length; i += TS24_PARALLEL) {
    const group = queries.slice(i, i + TS24_PARALLEL).map(async (q): Promise<Ts24Found> => {
      const hit = cut ? await call(['vat', 'in', [q]], TS24_PARTNER_MAX) : byVat.filter((p) => p.vat === q);
      return hit.length ? { cands: hit, byVat: true } : { cands: await call(['name', 'ilike', q], TS24_PARTNER_MAX), byVat: false };
    });
    out.push(...(await Promise.all(group)));
  }
  return out;
}

/** Đọc file Excel Email: kiểm dòng, tra khách và liên hệ một lần cho mỗi MST hợp lệ, đánh dấu dòng có thể đã gửi. Chưa tạo gì trên TS24. */
export async function ts24ReadEmailExcel(
  bytes: Uint8Array, find: FindPartners, recent: RecentEmails,
): Promise<{ rows: Ts24EmailExcelRow[] }> {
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
  const sent = new Set((await recent(new Date(Date.now() - RESEND_MS))).map(sentKey));

  return {
    rows: parsed.map((r): Ts24EmailExcelRow => {
      const plain = { ...r, company: null, contact: null, newContact: false, lookupError: '' };
      if (r.error) return plain;
      const base = sent.has(sentKey(r)) ? { ...plain, maybeSent: true as const } : plain;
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

export type Ts24EmailResult = {
  odooId: number; name: string; warning: string; closed: boolean; mailed: boolean | null; contactCreated: boolean;
};
type EmailDeps = { odoo: () => OdooClient; tickets: Ts24TicketStore; audit: AuditStore };

/** Liên hệ nhận mail (bản cũ ts24MailPartner_, Ts24.js:343): có sẵn thì dùng, chưa có thì tạo trong công ty khớp MST. */
async function mailPartner(call: OdooCall, mst: string, to: string): Promise<{ id: number; created: boolean }> {
  const [found] = await ts24FindPartners(
    (cond, limit) => call<Ts24PartnerCand[]>('res.partner', 'search_read', [[cond]], { fields: TS24_PARTNER_FIELDS, limit }),
    [mst],
  );
  const cands = found?.cands ?? [];
  if (!cands.length) throw new ValidationError(`Không tìm thấy khách hàng có MST ${mst}`);
  const hit = ts24MailMatch(cands, to);
  if (hit) return { id: hit.id, created: false };
  if (!found!.byVat) throw new ValidationError(TS24_NAME_ONLY_MSG);
  const co = ts24Company(cands);
  // Tra MST dừng ở 20 kết quả, và dòng trước cùng lô có thể vừa tạo liên hệ: tìm email trong công ty trước khi tạo.
  if (co) {
    const again = ts24MailMatch(await call<{ id: number; email: string | false }[]>('res.partner', 'search_read',
      [[['email', 'ilike', to], '|', ['id', '=', co.id], ['parent_id', '=', co.id]]], { fields: ['email'], limit: 20 }), to);
    if (again) return { id: again.id, created: false };
  }
  const id = await call<number>('res.partner', 'create', [{
    name: to, email: to, is_company: false, parent_id: co?.id || false, vat: co?.vat || cands[0]!.vat || false,
  }]);
  return { id, created: true };
}

/** Thân `Ts24TicketService.createEmail`, chạy trong withSession. Sau khi ticket có trên Odoo không ném lỗi nào. */
export async function ts24CreateEmail(
  deps: EmailDeps, sid: string, odooUid: number, actor: CurrentUser, input: Ts24CreateEmailInput,
): Promise<Ts24EmailResult> {
  const odoo = deps.odoo();
  const call: OdooCall = (model, method, args, kwargs) => odoo.callKw(sid, model, method, args, kwargs);
  const to = input.email;
  const partner = await mailPartner(call, input.mst, to);
  const { odooId, warnings, readName } = await ts24CreateTicket(
    call, deps.tickets, input, { id: partner.id, email: to, description: '' },
    { userId: actor.id, mst: input.mst, kenh: 'C', title: input.title, kind: 'email', noiDung: input.title, draft: input.draft },
  );

  // Ticket đã có: lỗi nào (kể cả Ts24AuthError) thoát ra thì withSession xóa phiên và client chạy lại dòng,
  // tức thêm một ticket và một mail cho khách. Từ đây mọi lỗi chỉ là warning.
  let name = '';
  try {
    name = await readName();
  } catch (e) {
    warnings.push(WARN_NAME + msgOf(e));
  }
  const nm = name || 'id ' + odooId;
  let mailed: boolean | null = false;
  try {
    await call('helpdesk.ticket', 'message_post', [[odooId]], {
      body: ts24MailBody(input.title, input.mailBody), message_type: 'comment', subtype_xmlid: 'mail.mt_comment', partner_ids: [partner.id],
    });
    mailed = true;
  } catch (e) {
    // Mất phản hồi: mail có thể đã đi, không bao giờ gửi lại.
    if (e instanceof Ts24ConnError) {
      mailed = null;
      warnings.push(`Đã tạo ticket ${nm}. ${TS24_MAIL_UNSURE_MSG}`);
    } else warnings.push(`Đã tạo ticket ${nm} nhưng chưa gửi được mail: ${msgOf(e)}`);
  }
  if (mailed !== false) {
    // Không ghi nội dung mail, email người nhận. Nhật ký chỉ là dấu vết: lỗi ghi bỏ qua.
    await deps.audit
      .record({ actorId: actor.id, action: 'ts24.mail_send', targetId: actor.id, detail: { ticket: name || odooId, result: mailed ? 'sent' : 'unknown' } })
      .catch(() => undefined);
  }
  let closed = false;
  if (mailed === true) {
    try {
      await ts24WriteClose(odoo, deps.tickets, sid, odooUid, actor.id, [odooId]);
      closed = true;
    } catch (e) {
      warnings.push(`Đã tạo ticket ${nm} nhưng chưa đóng được: ${msgOf(e)}`);
    }
  }
  return { odooId, name, warning: warnings.join(' '), closed, mailed, contactCreated: partner.created };
}
