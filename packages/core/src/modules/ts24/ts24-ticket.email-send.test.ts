import { TS24_MAIL_UNSURE_MSG, TS24_NAME_ONLY_MSG, type CurrentUser, type Ts24CreateEmailInput } from '@ts24-htkh/shared';
import { describe, expect, it, vi } from 'vitest';
import { ConflictError, ForbiddenError, Ts24AuthError, Ts24ConnError, Ts24Error, Ts24UnknownError, ValidationError } from '../../errors';
import type { TemplateStore } from '../reports/template-store';
import { Ts24TicketService } from './ts24-ticket.service';

const actor: CurrentUser = {
  id: '00000000-0000-4000-8000-000000000001', email: 'nv@example.com', fullName: 'NV', role: 'staff', teamId: 't1', avatarKey: null,
};
type Cand = { id: number; name: string; vat: string | false; email: string | false; is_company: boolean; parent_id: [number, string] | false };
const co: Cand = { id: 1, name: 'Cty A', vat: '0301', email: 'info@a.vn', is_company: true, parent_id: false };
const nva: Cand = { id: 2, name: 'Nguyễn A', vat: '0301', email: 'A@a.vn; b@a.vn', is_company: false, parent_id: [1, 'Cty A'] };
type H = (args: unknown[], kwargs?: Record<string, unknown>) => unknown;
type Call = { key: string; args: unknown[]; kwargs?: Record<string, unknown> };

/** Odoo giả: `search_read` res.partner trả theo toán tử đầu domain (`vat in`, `name ilike`, `email ilike`). */
function setup(over: Record<string, H> = {}, find: { byVat?: Cand[]; byName?: Cand[]; inCo?: Cand[] } = {}) {
  const { byVat = [co, nva], byName = [], inCo = [] } = find;
  const calls: Call[] = [];
  const handlers: Record<string, H> = {
    'res.partner/search_read': (args) => {
      const first = (args[0] as unknown[][])[0]!;
      return first[0] === 'email' ? inCo : first[1] === 'in' ? byVat : byName;
    },
    'res.partner/create': () => 50,
    'helpdesk.ticket/create': () => 9,
    'helpdesk.ticket/read': () => [{ name: 'TICKET/9' }],
    'helpdesk.ticket/message_post': () => 100,
    'helpdesk.ticket/write': () => true,
    ...over,
  };
  const odoo = {
    callKw: vi.fn(async (_sid: string, model: string, method: string, args: unknown[], kwargs?: Record<string, unknown>) => {
      const key = `${model}/${method}`;
      calls.push({ key, args, kwargs });
      return handlers[key]!(args, kwargs);
    }),
  };
  let cleared = 0;
  const session = {
    // Như Ts24SessionService.withSession: Ts24AuthError thoát ra thì xóa phiên.
    withSession: async (_a: unknown, fn: (sid: string, row: { odooUid: number }) => unknown) => {
      try {
        return await fn('sid', { odooUid: 7 });
      } catch (e) {
        if (e instanceof Ts24AuthError) cleared++;
        throw e;
      }
    },
  };
  const tickets = { insert: vi.fn(async () => undefined), setNames: vi.fn(async () => undefined), markClosed: vi.fn(async () => undefined) };
  const audit = { record: vi.fn(async () => undefined) };
  const svc = new Ts24TicketService({
    session: session as never, odoo: () => odoo as never, tickets: tickets as never, templates: {} as TemplateStore, audit,
  });
  const keys = () => calls.map((c) => c.key);
  return { svc, calls, keys, tickets, audit, cleared: () => cleared };
}

const P = (id: number, name: string) => ({ id, name });
const input = (over: Partial<Ts24CreateEmailInput> = {}): Ts24CreateEmailInput => ({
  mst: '0301', email: 'a@a.vn', title: 'Thông báo <x>', mailBody: 'Dòng 1\nDòng 2',
  ticketType: P(11, 'Hỗ trợ'), tag: P(12, 'Email'), team: P(13, 'HTKH'),
  teamHead: null, user: P(14, 'NV'), subject: null, category: null, subCategory: null,
  draft: { kenh1: '', kenh2: 'Email Hoàn Thành', phanLoai: 'Thông báo', count: 1 }, ...over,
});

describe('Ts24TicketService.createEmail', () => {
  it('tài khoản không có ts24.use bị chặn, không gọi Odoo', async () => {
    const t = setup();
    await expect(t.svc.createEmail({ ...actor, id: '' }, input())).rejects.toBeInstanceOf(ForbiddenError);
    expect(t.calls).toHaveLength(0);
  });

  it('lô của người khác (trình duyệt đã đổi tài khoản): ConflictError, không gọi Odoo', async () => {
    const t = setup();
    await expect(t.svc.createEmail(actor, input({ userId: '00000000-0000-4000-8000-000000000002' }))).rejects.toBeInstanceOf(ConflictError);
    expect(t.calls).toHaveLength(0);
  });

  it.each([actor.id, undefined])('lô của mình hoặc bản cũ không gửi userId (%s): tạo', async (userId) => {
    await expect(setup().svc.createEmail(actor, input({ userId }))).resolves.toMatchObject({ mailed: true });
  });

  it('liên hệ có sẵn: tạo ticket, gửi mail, đóng, ghi nhật ký sent', async () => {
    const t = setup();
    const r = await t.svc.createEmail(actor, input());
    expect(r).toEqual({ odooId: 9, name: 'TICKET/9', warning: '', closed: true, mailed: true, contactCreated: false });
    expect(t.keys()).not.toContain('res.partner/create');
    const create = t.calls.find((c) => c.key === 'helpdesk.ticket/create')!.args[0] as Record<string, unknown>;
    expect(create).toMatchObject({
      partner_id: 2, email: 'a@a.vn', email_subject: 'Thông báo <x>', description: '', state: 'staff_replied',
      ticket_type: 11, team_id: 13, user_id: 14, team_head: false, tag_ids: [[6, 0, [12]]],
    });
    const post = t.calls.find((c) => c.key === 'helpdesk.ticket/message_post')!;
    expect(post.args).toEqual([[9]]);
    expect(post.kwargs).toEqual({
      body: '<p><b>Thông báo &lt;x&gt;</b></p>Dòng 1<br>Dòng 2', message_type: 'comment', subtype_xmlid: 'mail.mt_comment', partner_ids: [2],
    });
    expect(t.calls.find((c) => c.key === 'helpdesk.ticket/write')!.args).toEqual([[9], { close_by: 7, stage_id: 1 }]);
    expect(t.audit.record).toHaveBeenCalledTimes(1);
    expect(t.audit.record).toHaveBeenCalledWith({
      actorId: actor.id, action: 'ts24.mail_send', targetId: actor.id, detail: { ticket: 'TICKET/9', result: 'sent' },
    });
  });

  it('ghi DB kind email, kênh C, nội dung là tiêu đề, kèm nháp', async () => {
    const t = setup();
    await t.svc.createEmail(actor, input());
    expect(t.tickets.insert).toHaveBeenCalledWith({
      userId: actor.id, odooId: 9, mst: '0301', kenh: 'C', title: 'Thông báo <x>', kind: 'email', noiDung: 'Thông báo <x>',
      draft: { kenh1: '', kenh2: 'Email Hoàn Thành', phanLoai: 'Thông báo', count: 1 },
    });
  });

  it('liên hệ mới: tìm lại trong công ty, không thấy thì tạo', async () => {
    const t = setup();
    const r = await t.svc.createEmail(actor, input({ email: 'moi@a.vn' }));
    const keys = t.keys();
    expect(keys.indexOf('res.partner/search_read', 1)).toBeLessThan(keys.indexOf('res.partner/create'));
    const again = t.calls.filter((c) => c.key === 'res.partner/search_read').at(-1)!;
    expect(again.args).toEqual([[['email', 'ilike', 'moi@a.vn'], '|', ['id', '=', 1], ['parent_id', '=', 1]]]);
    expect(again.kwargs).toMatchObject({ limit: 20 });
    expect(t.calls.find((c) => c.key === 'res.partner/create')!.args).toEqual([
      { name: 'moi@a.vn', email: 'moi@a.vn', is_company: false, parent_id: 1, vat: '0301' },
    ]);
    expect((t.calls.find((c) => c.key === 'helpdesk.ticket/create')!.args[0] as Record<string, unknown>).partner_id).toBe(50);
    expect(r.contactCreated).toBe(true);
  });

  it('MST không có công ty: không tìm lại trong công ty, tạo liên hệ không có parent, lấy MST của kết quả tra', async () => {
    const t = setup({}, { byVat: [{ ...nva, id: 3, parent_id: false, email: 'x@a.vn' }] });
    const r = await t.svc.createEmail(actor, input({ email: 'moi@a.vn' }));
    expect(t.calls.filter((c) => c.key === 'res.partner/search_read')).toHaveLength(1);
    expect(t.calls.find((c) => c.key === 'res.partner/create')!.args).toEqual([
      { name: 'moi@a.vn', email: 'moi@a.vn', is_company: false, parent_id: false, vat: '0301' },
    ]);
    expect(r.contactCreated).toBe(true);
  });

  it('liên hệ mới nhưng tìm lại trong công ty đã có (dòng trước vừa tạo): dùng lại, không tạo', async () => {
    const t = setup({}, { inCo: [{ ...nva, id: 77, email: 'MOI@a.vn' }] });
    const r = await t.svc.createEmail(actor, input({ email: 'moi@a.vn' }));
    expect(t.keys()).not.toContain('res.partner/create');
    expect((t.calls.find((c) => c.key === 'helpdesk.ticket/create')!.args[0] as Record<string, unknown>).partner_id).toBe(77);
    expect(r.contactCreated).toBe(false);
  });

  it('chỉ khớp tên: ValidationError, không tạo gì', async () => {
    const t = setup({}, { byVat: [], byName: [{ ...co, vat: '9999' }] });
    await expect(t.svc.createEmail(actor, input({ email: 'moi@a.vn' }))).rejects.toThrow(new ValidationError(TS24_NAME_ONLY_MSG));
    expect(t.keys().filter((k) => k.endsWith('/create'))).toEqual([]);
  });

  it('không có khách: ValidationError', async () => {
    const t = setup({}, { byVat: [], byName: [] });
    await expect(t.svc.createEmail(actor, input())).rejects.toThrow('Không tìm thấy khách hàng có MST 0301');
    expect(t.keys()).not.toContain('helpdesk.ticket/create');
  });

  it('mất kết nối khi tạo ticket: Ts24UnknownError, không gửi mail', async () => {
    const t = setup({ 'helpdesk.ticket/create': () => { throw new Ts24ConnError('mất kết nối'); } });
    await expect(t.svc.createEmail(actor, input())).rejects.toBeInstanceOf(Ts24UnknownError);
    expect(t.keys()).not.toContain('helpdesk.ticket/message_post');
    expect(t.tickets.insert).not.toHaveBeenCalled();
  });

  it('mất kết nối khi gửi mail: mailed null, không đóng, không gửi lại, nhật ký unknown', async () => {
    const t = setup({ 'helpdesk.ticket/message_post': () => { throw new Ts24ConnError('mất kết nối'); } });
    const r = await t.svc.createEmail(actor, input());
    expect(r.mailed).toBeNull();
    expect(r.closed).toBe(false);
    expect(r.warning).toBe(`Đã tạo ticket TICKET/9. ${TS24_MAIL_UNSURE_MSG}`);
    expect(t.keys().filter((k) => k === 'helpdesk.ticket/message_post')).toHaveLength(1);
    expect(t.keys()).not.toContain('helpdesk.ticket/write');
    expect(t.audit.record).toHaveBeenCalledWith(expect.objectContaining({ detail: { ticket: 'TICKET/9', result: 'unknown' } }));
  });

  it('hết phiên khi gửi mail: không ném, mailed false, phiên không bị xóa', async () => {
    const t = setup({ 'helpdesk.ticket/message_post': () => { throw new Ts24AuthError(); } });
    const r = await t.svc.createEmail(actor, input());
    expect(r).toMatchObject({ mailed: false, closed: false });
    expect(r.warning).toBe('Đã tạo ticket TICKET/9 nhưng chưa gửi được mail: Phiên TS24 đã hết hạn, vui lòng đăng nhập lại');
    expect(t.cleared()).toBe(0);
    expect(t.keys()).not.toContain('helpdesk.ticket/write');
    expect(t.audit.record).not.toHaveBeenCalled();
  });

  it('đóng lỗi (kể cả hết phiên): closed false, mailed true, không ném', async () => {
    const t = setup({ 'helpdesk.ticket/write': () => { throw new Ts24Error('Odoo lỗi'); } });
    const r = await t.svc.createEmail(actor, input());
    expect(r).toMatchObject({ closed: false, mailed: true, warning: 'Đã tạo ticket TICKET/9 nhưng chưa đóng được: Odoo lỗi' });
    const a = setup({ 'helpdesk.ticket/write': () => { throw new Ts24AuthError(); } });
    const ra = await a.svc.createEmail(actor, input());
    expect(ra).toMatchObject({ closed: false, mailed: true });
    expect(a.cleared()).toBe(0);
  });

  it('hết phiên khi đọc tên hoặc lỗi ghi nhật ký: vẫn trả kết quả, phiên không bị xóa', async () => {
    const t = setup({ 'helpdesk.ticket/read': () => { throw new Ts24AuthError(); } });
    t.audit.record.mockRejectedValueOnce(new Error('db'));
    const r = await t.svc.createEmail(actor, input());
    expect(r).toMatchObject({ odooId: 9, name: '', mailed: true, closed: true });
    expect(r.warning).toContain('chưa đọc được mã ticket');
    expect(t.cleared()).toBe(0);
    expect(t.audit.record).toHaveBeenCalledWith(expect.objectContaining({ detail: { ticket: 9, result: 'sent' } }));
  });

  it('nhật ký không chứa nội dung mail, email người nhận', async () => {
    const t = setup();
    await t.svc.createEmail(actor, input({ email: 'moi@a.vn', mailBody: 'bí mật' }));
    const logged = JSON.stringify(t.audit.record.mock.calls);
    expect(logged).not.toContain('moi@a.vn');
    expect(logged).not.toContain('bí mật');
    expect(logged).not.toContain('Thông báo');
  });
});
