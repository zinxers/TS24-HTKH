import {
  ts24NoteHtml,
  ts24PickPartner,
  type CurrentUser,
  type Ts24CreateTicketInput,
  type Ts24LookupItem,
  type Ts24Mine,
  type Ts24OptionField,
  type Ts24EmailExcelRow,
  type Ts24ExcelRow,
  type Ts24PartnerCand,
  type Ts24Pick,
} from '@ts24-htkh/shared';
import { AppError, Ts24ConnError, Ts24UnknownError, ValidationError } from '../../errors';
import type { OdooClient } from '../../integrations/ts24/odoo-client';
import type { Ts24TicketStore } from '../../unit-of-work';
import type { Ts24SessionService } from './ts24-session.service';
import type { TemplateStore } from '../reports/template-store';
import { ts24ReadExcel } from './ts24-ticket-excel';
import { TS24_PARTNER_FIELDS, ts24FindPartners, ts24ReadEmailExcel } from './ts24-ticket-email';
import { ts24MineTickets } from './ts24-ticket-mine';
import { Ts24Policy } from './ts24.policy';

export interface Ts24TicketServiceDeps {
  session: Ts24SessionService;
  odoo: () => OdooClient;
  tickets: Ts24TicketStore;
  templates: TemplateStore;
}

const LOOKUP_FIELDS = ['name', 'vat', 'email'];
const WARN = 'Đã tạo ticket nhưng lỗi khi đính ảnh / ghi log note: ';
const m2o = (p: Ts24Pick | null) => p?.id ?? false;
// Lỗi DB có thể chứa SQL: chỉ đưa thông báo AppError (tiếng Việt) ra ngoài.
const msgOf = (e: unknown) => (e instanceof AppError ? e.message : 'lỗi hệ thống');

/** Tra khách theo MST và tạo ticket TS24 (Odoo) từ ảnh. Không bao giờ gửi lại helpdesk.ticket.create. */
export class Ts24TicketService {
  constructor(private readonly deps: Ts24TicketServiceDeps) {}

  private findPartners(actor: CurrentUser, msts: string[], fields = LOOKUP_FIELDS) {
    return this.deps.session.withSession(actor, (sid) =>
      ts24FindPartners(
        (cond, limit) =>
          this.deps.odoo().callKw<Ts24PartnerCand[]>(sid, 'res.partner', 'search_read', [[cond]], { fields, limit }),
        msts,
      ),
    );
  }

  async lookup(actor: CurrentUser, msts: string[]): Promise<{ items: Ts24LookupItem[] }> {
    Ts24Policy.assert(actor, 'ts24.use');
    const uniq = [...new Set(msts)];
    const found = await this.findPartners(actor, uniq);
    const items = uniq.map((mst, i): Ts24LookupItem => {
      const p = ts24PickPartner(found[i]?.cands ?? []);
      if (!p) return { mst, partner: null, error: `Không tìm thấy khách hàng có MST ${mst}` };
      return { mst, partner: { id: p.id, name: p.name, vat: p.vat || '', email: p.email || '' }, error: '' };
    });
    return { items };
  }

  /** Đọc file Excel Ticket: kiểm dòng, tra khách một lần; chưa tạo gì trên TS24. */
  async readExcel(actor: CurrentUser, bytes: Uint8Array): Promise<{ rows: Ts24ExcelRow[] }> {
    Ts24Policy.assert(actor, 'ts24.use');
    return ts24ReadExcel(bytes, (msts) => this.lookup(actor, msts));
  }

  async excelTemplate(actor: CurrentUser): Promise<{ fileName: string; bytes: Uint8Array }> {
    Ts24Policy.assert(actor, 'ts24.use');
    return { fileName: 'TS24-ticket-mau.xlsx', bytes: await this.deps.templates.load('ts24-ticket-mau') };
  }

  /** Đọc file Excel Email: kiểm dòng, tra khách và liên hệ một lần; chưa tạo gì trên TS24. */
  async readEmailExcel(actor: CurrentUser, bytes: Uint8Array): Promise<{ rows: Ts24EmailExcelRow[] }> {
    Ts24Policy.assert(actor, 'ts24.use');
    return ts24ReadEmailExcel(bytes, (msts) => this.findPartners(actor, msts, TS24_PARTNER_FIELDS));
  }

  async excelEmailTemplate(actor: CurrentUser): Promise<{ fileName: string; bytes: Uint8Array }> {
    Ts24Policy.assert(actor, 'ts24.use');
    return { fileName: 'TS24-email-mau.xlsx', bytes: await this.deps.templates.load('ts24-email-mau') };
  }

  async create(actor: CurrentUser, input: Ts24CreateTicketInput): Promise<{ odooId: number; name: string; warning: string; closed: boolean }> {
    Ts24Policy.assert(actor, 'ts24.use');
    // autoClose dùng cho Excel/Email (bản cũ); ảnh đóng cuối lô để ít lệnh write (spec 5.4).
    // withSession gọi fn đúng một lần, không thử lại; fn không ném lỗi nào sau create nên phiên không bị xóa.
    return this.deps.session.withSession(actor, async (sid, row) => {
      const odoo = this.deps.odoo();
      const call = <T>(model: string, method: string, args: unknown[], kwargs?: Record<string, unknown>) =>
        odoo.callKw<T>(sid, model, method, args, kwargs);

      const [partner] = await call<{ id: number; email: string | false }[]>(
        'res.partner', 'search_read', [[['id', '=', input.partnerId]]], { fields: ['email'], limit: 1 },
      );
      if (!partner) throw new ValidationError('Không tìm thấy khách hàng đã chọn trên TS24');

      let odooId: number;
      try {
        odooId = await call<number>('helpdesk.ticket', 'create', [{
          email_subject: input.title, ticket_type: input.ticketType.id, team_id: input.team.id,
          team_head: m2o(input.teamHead), user_id: m2o(input.user), subject_id: m2o(input.subject),
          category_id: m2o(input.category), sub_category_id: m2o(input.subCategory),
          tag_ids: [[6, 0, [input.tag.id]]], partner_id: partner.id, email: partner.email || false,
          description: input.noiDung, state: 'staff_replied',
        }]);
      } catch (e) {
        // Không có phản hồi: Odoo có thể đã tạo, gửi lại là thêm một ticket và email cho khách.
        if (e instanceof Ts24ConnError) throw new Ts24UnknownError();
        throw e;
      }

      // Ticket đã có trên Odoo: từ đây mọi lỗi (kể cả hết phiên) chỉ là warning.
      const warnings: string[] = [];
      try {
        await this.deps.tickets.insert({
          userId: actor.id, odooId, mst: input.mst, kenh: input.kenhCode, title: input.title, kind: input.kind, noiDung: input.noiDung, draft: input.draft,
        });
      } catch {
        warnings.push(`Đã tạo ticket (id ${odooId}) nhưng lỗi khi lưu vào hệ thống`);
      }

      const readName = async () => {
        const [rec] = await call<{ name: string }[]>('helpdesk.ticket', 'read', [[odooId]], { fields: ['name'] });
        const name = rec?.name ?? '';
        await this.deps.tickets.setName(actor.id, odooId, name).catch(() => {
          warnings.push(`Đã tạo ticket ${name} nhưng lỗi khi lưu tên vào hệ thống`);
        });
        return name;
      };
      const note = async () => {
        if (!input.image && !input.logNote) return;
        const { image } = input;
        const attIds = image
          ? [await call<number>('ir.attachment', 'create', [{
              name: image.name, datas: image.base64, mimetype: image.mimeType, res_model: 'helpdesk.ticket', res_id: odooId,
            }])]
          : [];
        await call('mail.message', 'create', [{
          model: 'helpdesk.ticket', res_id: odooId, body: ts24NoteHtml(input.logNote), message_type: 'comment',
          subtype_id: 2, attachment_ids: [[6, 0, attIds]],
        }]);
      };
      const [nameRes, noteRes] = await Promise.allSettled([readName(), note()]);
      for (const r of [nameRes, noteRes]) if (r.status === 'rejected') warnings.push(WARN + msgOf(r.reason));
      const name = nameRes.status === 'fulfilled' ? nameRes.value : '';
      let closed = false;
      if (input.autoClose) {
        try {
          await this.writeClose(odoo, sid, row.odooUid, actor.id, [odooId]);
          closed = true;
        } catch (e) {
          warnings.push(`Đã tạo ticket ${name || 'id ' + odooId} nhưng chưa đóng được: ${msgOf(e)}`);
        }
      }
      return { odooId, name, warning: warnings.join('; '), closed };
    });
  }

  private async writeClose(odoo: OdooClient, sid: string, odooUid: number, actorId: string, ids: number[]): Promise<void> {
    await odoo.callKw(sid, 'helpdesk.ticket', 'write', [ids, { close_by: odooUid, stage_id: 1 }]);
    // Odoo đã đóng: lỗi ghi DB không được làm giao diện báo 0 ticket đóng; lần đóng sau gửi lại write idempotent.
    await this.deps.tickets.markClosed(actorId, ids).catch(() => undefined);
  }

  /** Đóng một lô ticket của chính actor bằng một lệnh write (bản cũ Ts24.js:536). */
  async close(actor: CurrentUser, ids: number[]): Promise<{ closed: number[]; names: Record<number, string> }> {
    Ts24Policy.assert(actor, 'ts24.use');
    const owned = await this.deps.tickets.ownedOpen(actor.id, ids);
    if (owned.length === 0) return { closed: [], names: {} };
    // Lỗi write (kể cả hết phiên) ném như thường: chưa đổi gì nên để withSession xóa phiên hết hạn là đúng.
    return this.deps.session.withSession(actor, async (sid, row) => {
      const odoo = this.deps.odoo();
      await this.writeClose(odoo, sid, row.odooUid, actor.id, owned);
      const names: Record<number, string> = {};
      try {
        const recs = await odoo.callKw<{ id: number; name: string }[]>(sid, 'helpdesk.ticket', 'read', [owned], { fields: ['name'] });
        for (const r of recs) {
          names[r.id] = r.name;
          // setName chỉ ghi khi dòng chưa có tên (lần create đọc tên lỗi), không ghi đè.
          await this.deps.tickets.setName(actor.id, r.id, r.name);
        }
      } catch {
        // Ticket đã đóng: lỗi đọc/lưu tên không đổi kết quả.
      }
      return { closed: owned, names };
    });
  }

  async mine(actor: CurrentUser, { sync }: { sync: boolean }): Promise<Ts24Mine> {
    Ts24Policy.assert(actor, 'ts24.use');
    return ts24MineTickets(this.deps, actor, sync);
  }

  /** "Điền nhanh" từ một ticket có sẵn (bản cũ ts24TicketInfo_, Ts24.js:175). ref đã chuẩn hóa: TICKET/123 hoặc số id. */
  async info(actor: CurrentUser, ref: string): Promise<Partial<Record<Ts24OptionField, Ts24Pick | null>>> {
    Ts24Policy.assert(actor, 'ts24.use');
    const domain = /^\d+$/.test(ref) ? [['id', '=', Number(ref)]] : [['name', '=', ref]];
    return this.deps.session.withSession(actor, async (sid) => {
      const odoo = this.deps.odoo();
      const [r] = await odoo.callKw<Record<string, unknown>[]>(sid, 'helpdesk.ticket', 'search_read', [domain], {
        fields: ['ticket_type', 'tag_ids', 'team_id', 'subject_id', 'category_id', 'sub_category_id'], limit: 1,
      });
      if (!r) throw new ValidationError(`Không tìm thấy ticket ${ref} trên TS24`);
      const pick = (v: unknown): Ts24Pick | null =>
        Array.isArray(v) && v.length > 1 ? { id: Number(v[0]), name: String(v[1]) } : null;
      const tagIds = Array.isArray(r.tag_ids) ? (r.tag_ids as number[]) : [];
      let tag: Ts24Pick | null = null;
      if (tagIds.length) {
        const [t] = await odoo.callKw<Ts24Pick[]>(sid, 'helpdesk.tags', 'search_read', [[['id', '=', tagIds[0]]]], {
          fields: ['name'], limit: 1,
        });
        if (t) tag = { id: t.id, name: String(t.name) };
      }
      return {
        ticketType: pick(r.ticket_type), tag, team: pick(r.team_id),
        subject: pick(r.subject_id), category: pick(r.category_id), subCategory: pick(r.sub_category_id),
      };
    });
  }
}
