import type { Ts24CreateTicketInput, Ts24Pick } from '@ts24-htkh/shared';
import { AppError, Ts24ConnError, Ts24UnknownError } from '../../errors';
import type { OdooClient } from '../../integrations/ts24/odoo-client';
import type { Ts24TicketStore } from '../../unit-of-work';

export type OdooCall = <T>(model: string, method: string, args: unknown[], kwargs?: Record<string, unknown>) => Promise<T>;
type TicketFields = Pick<
  Ts24CreateTicketInput,
  'title' | 'ticketType' | 'tag' | 'team' | 'teamHead' | 'user' | 'subject' | 'category' | 'subCategory'
>;
type TicketRecord = Omit<Parameters<Ts24TicketStore['insert']>[0], 'odooId'>;

export const WARN = 'Đã tạo ticket nhưng lỗi khi đính ảnh / ghi log note: ';
export const WARN_NAME = 'Đã tạo ticket nhưng chưa đọc được mã ticket (mở trang Đóng ticket để lấy lại): ';
const m2o = (p: Ts24Pick | null) => p?.id ?? false;
// Lỗi DB có thể chứa SQL: chỉ đưa thông báo AppError (tiếng Việt) ra ngoài.
export const msgOf = (e: unknown) => (e instanceof AppError ? e.message : 'lỗi hệ thống');

/**
 * Tạo helpdesk.ticket và ghi ts24_ticket. Không bao giờ gửi lại create: mất kết nối thành Ts24UnknownError.
 * Sau create không ném: lỗi ghi DB thành warning; `readName` (có thể ném) để người gọi tự bắt.
 */
export async function ts24CreateTicket(
  call: OdooCall,
  tickets: Ts24TicketStore,
  input: TicketFields,
  partner: { id: number; email: string | false; description: string },
  rec: TicketRecord,
): Promise<{ odooId: number; warnings: string[]; readName: () => Promise<string> }> {
  let odooId: number;
  try {
    odooId = await call<number>('helpdesk.ticket', 'create', [{
      email_subject: input.title, ticket_type: input.ticketType.id, team_id: input.team.id,
      team_head: m2o(input.teamHead), user_id: m2o(input.user), subject_id: m2o(input.subject),
      category_id: m2o(input.category), sub_category_id: m2o(input.subCategory),
      tag_ids: [[6, 0, [input.tag.id]]], partner_id: partner.id, email: partner.email || false,
      description: partner.description, state: 'staff_replied',
    }]);
  } catch (e) {
    // Không có phản hồi: Odoo có thể đã tạo, gửi lại là thêm một ticket và email cho khách.
    if (e instanceof Ts24ConnError) throw new Ts24UnknownError();
    throw e;
  }

  // Ticket đã có trên Odoo: từ đây mọi lỗi (kể cả hết phiên) chỉ là warning.
  const warnings: string[] = [];
  try {
    await tickets.insert({ ...rec, odooId });
  } catch {
    warnings.push(`Đã tạo ticket (id ${odooId}) nhưng lỗi khi lưu vào hệ thống`);
  }
  const readName = async () => {
    const [r] = await call<{ name: string }[]>('helpdesk.ticket', 'read', [[odooId]], { fields: ['name'] });
    const name = r?.name ?? '';
    await tickets.setNames(rec.userId, { [odooId]: name }).catch(() => {
      warnings.push(`Đã tạo ticket ${name} nhưng lỗi khi lưu tên vào hệ thống`);
    });
    return name;
  };
  return { odooId, warnings, readName };
}

export async function ts24WriteClose(
  odoo: OdooClient, tickets: Ts24TicketStore, sid: string, odooUid: number, actorId: string, ids: number[],
): Promise<void> {
  await odoo.callKw(sid, 'helpdesk.ticket', 'write', [ids, { close_by: odooUid, stage_id: 1 }]);
  // Odoo đã đóng: lỗi ghi DB không được làm giao diện báo 0 ticket đóng; lần đóng sau gửi lại write idempotent.
  await tickets.markClosed(actorId, ids).catch(() => undefined);
}
