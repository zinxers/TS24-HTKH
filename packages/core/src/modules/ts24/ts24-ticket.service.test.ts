import type { Ts24SessionRow } from '@ts24-htkh/db';
import { TS24_PARALLEL, type CurrentUser, type Ts24CreateTicketInput } from '@ts24-htkh/shared';
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, Ts24AuthError, Ts24UnknownError, ValidationError } from '../../errors';
import { OdooClient } from '../../integrations/ts24/odoo-client';
import { sealSessionId } from '../../integrations/ts24/session-crypto';
import type { Ts24SessionStore, Ts24TicketStore, UnitOfWork } from '../../unit-of-work';
import { Ts24SessionService } from './ts24-session.service';
import type { TemplateStore } from '../reports/template-store';
import { Ts24TicketService } from './ts24-ticket.service';

const BASE = 'https://ts24.test';
const KEY = randomBytes(32);
const actor: CurrentUser = {
  id: '00000000-0000-4000-8000-000000000001', email: 'nv@example.com', fullName: 'Nhân viên', role: 'staff',
  teamId: 't1', avatarKey: null,
};
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
/** Odoo báo hết phiên. */
const EXPIRED = () => json({ error: { code: 100, message: 'Odoo Session Expired', data: {} } });
const NET = () => {
  throw new TypeError('fetch failed');
};

type Handler = (args: unknown[], kwargs: Record<string, unknown>) => unknown;

function setup(routes: Record<string, Handler>, opts: { failInsert?: boolean } = {}) {
  const log: string[] = [];
  const calls: { key: string; args: unknown[]; kwargs: Record<string, unknown> }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    const key = url.replace(`${BASE}/web/dataset/call_kw/`, '');
    const { args, kwargs } = JSON.parse(init.body as string).params;
    calls.push({ key, args, kwargs });
    log.push(key);
    const h = routes[key];
    if (!h) throw new Error(`lệnh lạ ${key}`);
    const r = await h(args, kwargs);
    return r instanceof Response ? r : json({ result: r });
  }) as unknown as typeof globalThis.fetch;
  const odoo = new OdooClient({ baseUrl: BASE, db: 'db1', fetch });

  const rows = new Map<string, Ts24SessionRow>();
  rows.set(actor.id, {
    userId: actor.id, sessionIdEnc: sealSessionId(KEY, 'abc123'), odooUid: 7, odooLogin: actor.email,
    odooName: 'NV', checkedAt: '2026-12-07T00:00:00.000Z',
  });
  const sessions = {
    get: async (id: string) => rows.get(id) ?? null,
    deleteIfMatches: async (id: string, enc: string) => {
      if (rows.get(id)?.sessionIdEnc === enc) rows.delete(id);
    },
  } as unknown as Ts24SessionStore;
  const session = new Ts24SessionService({ odoo: () => odoo, sessions, uow: {} as UnitOfWork, sessionKey: () => KEY });

  const inserted: unknown[] = [];
  const closedMarks: number[][] = [];
  const names: Record<number, string>[] = [];
  const tickets = {
    insert: async (r: unknown) => {
      log.push('db:insert');
      if (opts.failInsert) throw new Error('insert into ts24_ticket failed');
      inserted.push(r);
    },
    markClosed: async (_u: string, ids: number[]) => void closedMarks.push(ids),
    setNames: async (_u: string, n: Record<number, string>) => void names.push({ ...n }),
  } as unknown as Ts24TicketStore;

  const svc = new Ts24TicketService({ session, odoo: () => odoo, tickets, templates: {} as TemplateStore, audit: {} as never });
  const count = (key: string) => calls.filter((c) => c.key === key).length;
  return { svc, calls, log, rows, inserted, names, count, closedMarks };
}

const P = (id: number, name: string) => ({ id, name });
const input = (over: Partial<Ts24CreateTicketInput> = {}): Ts24CreateTicketInput => ({
  partnerId: 9, mst: '0101234567', kenhCode: 'PI', title: 'NVAN - PI - Lỗi ký số', noiDung: 'Lỗi ký số', logNote: '',
  ticketType: P(1, 'Điện thoại HT (1000)'), tag: P(2, 'Hỗ trợ sử dụng'), team: P(3, 'Hỗ trợ kỹ thuật'),
  teamHead: null, user: P(7, 'NV'), subject: P(5, 'S'), category: null, subCategory: null, image: null,
  kind: 'image', autoClose: false,
  draft: { kenh1: 'Chat Nhận thông tin', kenh2: 'Chat Hoàn Thành', phanLoai: '', count: 2 }, ...over,
});
const created = (over: Record<string, Handler> = {}): Record<string, Handler> => ({
  'res.partner/search_read': () => [{ id: 9, email: 'kh@example.com' }],
  'helpdesk.ticket/create': () => 55,
  'helpdesk.ticket/read': () => [{ id: 55, name: 'TICKET/0055' }],
  'ir.attachment/create': () => 77,
  'mail.message/create': () => 88,
  ...over,
});

describe('Ts24TicketService.lookup', () => {
  it('one vat-in call for all MSTs, name ilike only for missing ones, duplicate MST looked up once, 13-digit MST queried as 10-3', async () => {
    const t = setup({
      'res.partner/search_read': (args) => {
        const [field] = (args[0] as unknown[][])[0] as string[];
        if (field === 'vat') return [
          { id: 1, name: 'A', vat: '0101234567-001', email: 'a@x.vn' },
          { id: 2, name: 'B', vat: '0300000001', email: false },
        ];
        return [];
      },
    });
    const r = await t.svc.lookup(actor, ['0101234567001', '0300000001', '0101234567001', '999']);
    expect(t.calls.map((c) => [c.args, c.kwargs])).toEqual([
      [[[['vat', 'in', ['0101234567-001', '0300000001', '999']]]], { fields: ['name', 'vat', 'email'], limit: 60 }],
      [[[['name', 'ilike', '999']]], { fields: ['name', 'vat', 'email'], limit: 20 }],
    ]);
    expect(r.items).toEqual([
      { mst: '0101234567001', partner: { id: 1, name: 'A', vat: '0101234567-001', email: 'a@x.vn' }, candidates: [], error: '' },
      { mst: '0300000001', partner: { id: 2, name: 'B', vat: '0300000001', email: '' }, candidates: [], error: '' },
      { mst: '999', partner: null, candidates: [], error: 'Không tìm thấy khách hàng có MST 999' },
    ]);
  });

  it('kết quả chung đầy giới hạn: tra lại từng MST để không MST nào bị thiếu khách', async () => {
    const A = Array.from({ length: 45 }, (_, i) => ({ id: i + 1, name: `A${i}`, vat: '111', email: false }));
    const B = [{ id: 90, name: 'B1', vat: '222', email: false }, { id: 91, name: 'B2', vat: '222', email: false }];
    const t = setup({
      'res.partner/search_read': (args, kwargs) => {
        const [field, , q] = (args[0] as unknown[][])[0] as [string, string, string[]];
        return field === 'vat' ? [...A, ...B].filter((p) => q.includes(p.vat)).slice(0, kwargs.limit as number) : [];
      },
    });
    const r = await t.svc.lookup(actor, ['111', '222']);
    expect(r.items.map((i) => [i.partner?.id, i.candidates.length])).toEqual([[2, 20], [91, 2]]);
    expect(t.calls.map((c) => [(c.args[0] as unknown[][])[0], c.kwargs.limit])).toEqual([
      [['vat', 'in', ['111', '222']], 40], [['vat', 'in', ['111']], 20], [['vat', 'in', ['222']], 20],
    ]);
  });

  it('name ilike fallback runs at most TS24_PARALLEL at once, results in input order', async () => {
    let inFlight = 0;
    let peak = 0;
    const t = setup({
      'res.partner/search_read': async (args) => {
        const [field, , q] = (args[0] as unknown[][])[0] as string[];
        if (field === 'vat') return [];
        inFlight++;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight--;
        return [{ id: Number(q), name: `K${q}`, vat: q, email: false }];
      },
    });
    const msts = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const r = await t.svc.lookup(actor, msts);
    expect(peak).toBeLessThanOrEqual(TS24_PARALLEL);
    expect(r.items.map((i) => i.partner?.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('picks the 2nd of several matches', async () => {
    const t = setup({
      'res.partner/search_read': () => [
        { id: 1, name: 'Cha', vat: '0300000001', email: false },
        { id: 2, name: 'Con', vat: '0300000001', email: false },
        { id: 3, name: 'Khác', vat: '0300000001', email: false },
      ],
    });
    const r = await t.svc.lookup(actor, ['0300000001']);
    expect(r.items[0]?.partner?.id).toBe(2);
  });

  it('chỉ khớp tên và ra đúng một khách: vẫn trả candidates để giao diện nhắc kiểm tra', async () => {
    const t = setup({
      'res.partner/search_read': (args) => ((args[0] as unknown[][])[0]![0] === 'vat' ? [] : [{ id: 1, name: 'Chi nhánh 030', vat: '0399', email: false }]),
    });
    const only = { id: 1, name: 'Chi nhánh 030', vat: '0399', email: '' };
    expect((await t.svc.lookup(actor, ['030'])).items).toEqual([{ mst: '030', partner: only, candidates: [only], error: '' }]);
  });

  it('nhiều khách cùng MST: trả đủ danh sách theo thứ tự TS24, vat và email false thành chuỗi rỗng', async () => {
    const t = setup({
      'res.partner/search_read': (args) => ((args[0] as unknown[][])[0]![0] === 'vat' ? [] : [
        { id: 1, name: 'Cha 030', vat: '0300000001', email: 'a@x.vn' },
        { id: 2, name: 'Con 030', vat: false, email: false },
        { id: 3, name: 'Khác 030', vat: '0300000001-001', email: false },
      ]),
    });
    const r = await t.svc.lookup(actor, ['030']);
    expect(r.items).toEqual([{
      mst: '030',
      partner: { id: 2, name: 'Con 030', vat: '', email: '' },
      candidates: [
        { id: 1, name: 'Cha 030', vat: '0300000001', email: 'a@x.vn' },
        { id: 2, name: 'Con 030', vat: '', email: '' },
        { id: 3, name: 'Khác 030', vat: '0300000001-001', email: '' },
      ],
      error: '',
    }]);
  });
});

describe('Ts24TicketService.create', () => {
  it('lô của người khác (trình duyệt đã đổi tài khoản): ConflictError, không gọi Odoo', async () => {
    const t = setup(created());
    await expect(t.svc.create(actor, input({ userId: '00000000-0000-4000-8000-000000000002' }))).rejects.toBeInstanceOf(ConflictError);
    expect(t.calls).toEqual([]);
  });

  it.each([actor.id, undefined])('lô của mình hoặc bản cũ không gửi userId (%s): tạo', async (userId) => {
    await expect(setup(created()).svc.create(actor, input({ userId }))).resolves.toMatchObject({ odooId: 55 });
  });

  it('create lưu noiDung và draft; sends the legacy create fields, inserts ts24_ticket before reading name, returns name', async () => {
    const t = setup(created());
    const r = await t.svc.create(actor, input());
    expect(r).toEqual({ odooId: 55, name: 'TICKET/0055', warning: '', closed: false });
    expect(t.calls.find((c) => c.key === 'helpdesk.ticket/create')?.args).toEqual([{
      email_subject: 'NVAN - PI - Lỗi ký số', ticket_type: 1, team_id: 3, team_head: false, user_id: 7,
      subject_id: 5, category_id: false, sub_category_id: false, tag_ids: [[6, 0, [2]]], partner_id: 9,
      email: 'kh@example.com', description: 'Lỗi ký số', state: 'staff_replied',
    }]);
    expect(t.calls[0]).toMatchObject({ args: [[['id', '=', 9]]], kwargs: { fields: ['email'], limit: 1 } });
    expect(t.log).toEqual(['res.partner/search_read', 'helpdesk.ticket/create', 'db:insert', 'helpdesk.ticket/read']);
    expect(t.inserted).toEqual([{ userId: actor.id, odooId: 55, mst: '0101234567', kenh: 'PI', title: 'NVAN - PI - Lỗi ký số', kind: 'image', noiDung: 'Lỗi ký số', draft: input().draft }]);
    expect(t.names).toEqual([{ 55: 'TICKET/0055' }]);
  });

  it('conn error during create gives TS24_UNKNOWN and no retry', async () => {
    const t = setup(created({ 'helpdesk.ticket/create': NET }));
    const err = await t.svc.create(actor, input()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Ts24UnknownError);
    expect(err).toMatchObject({
      code: 'TS24_UNKNOWN', status: 502,
      message: 'Không rõ ticket đã được tạo hay chưa — kiểm tra trên TS24 trước khi tạo lại',
    });
    expect(t.count('helpdesk.ticket/create')).toBe(1);
    expect(t.inserted).toEqual([]);
    expect(t.rows.size).toBe(1);
  });

  it('TS24_AUTH before create is thrown (image safe to resend)', async () => {
    const t = setup(created({ 'res.partner/search_read': EXPIRED }));
    await expect(t.svc.create(actor, input())).rejects.toBeInstanceOf(Ts24AuthError);
    expect(t.count('helpdesk.ticket/create')).toBe(0);
  });

  it('session expiring after create still returns the ticket with a warning and keeps the session row', async () => {
    const t = setup(created({ 'helpdesk.ticket/read': EXPIRED, 'ir.attachment/create': EXPIRED, 'mail.message/create': EXPIRED }));
    const r = await t.svc.create(actor, input({ logNote: 'ghi chú', image: { name: 'a.jpg', mimeType: 'image/jpeg', base64: 'QUJD' } }));
    expect(r.odooId).toBe(55);
    expect(r.warning).toMatch(/^Đã tạo ticket nhưng lỗi khi đính ảnh \/ ghi log note: /);
    expect(t.rows.size).toBe(1);
    expect(t.inserted).toHaveLength(1);
    expect(t.count('helpdesk.ticket/create')).toBe(1);
  });

  it('lỗi đọc tên báo đúng việc, không đổ cho đính ảnh / log note', async () => {
    const t = setup(created({ 'helpdesk.ticket/read': EXPIRED }));
    const r = await t.svc.create(actor, input());
    expect(r).toMatchObject({ odooId: 55, name: '' });
    expect(r.warning).toMatch(/^Đã tạo ticket nhưng chưa đọc được mã ticket \(mở trang Đóng ticket để lấy lại\): /);
  });

  it('DB insert failure is a warning with the ticket id, never an error', async () => {
    const t = setup(created(), { failInsert: true });
    const r = await t.svc.create(actor, input());
    expect(r).toMatchObject({ odooId: 55, name: 'TICKET/0055' });
    expect(r.warning).toContain('55');
    expect(r.warning).not.toMatch(/insert|ts24_ticket/);
  });

  it('unknown partner creates nothing', async () => {
    const t = setup(created({ 'res.partner/search_read': () => [] }));
    await expect(t.svc.create(actor, input())).rejects.toThrow(new ValidationError('Không tìm thấy khách hàng đã chọn trên TS24'));
    expect(t.count('helpdesk.ticket/create')).toBe(0);
  });

  it('log note is HTML-escaped on the server', async () => {
    const t = setup(created());
    const image = { name: 'MST-PI-x.jpg', mimeType: 'image/png' as const, base64: 'QUJD' };
    await t.svc.create(actor, input({ logNote: '<b>a & b</b>\nx', image }));
    expect(t.calls.find((c) => c.key === 'ir.attachment/create')?.args).toEqual([{
      name: 'MST-PI-x.jpg', datas: 'QUJD', mimetype: 'image/png', res_model: 'helpdesk.ticket', res_id: 55,
    }]);
    expect(t.calls.find((c) => c.key === 'mail.message/create')?.args).toEqual([{
      model: 'helpdesk.ticket', res_id: 55, body: '&lt;b&gt;a &amp; b&lt;/b&gt;<br>x', message_type: 'comment',
      subtype_id: 2, attachment_ids: [[6, 0, [77]]],
    }]);
  });

  it('kind excel ghi vào ts24_ticket', async () => {
    const t = setup(created());
    await t.svc.create(actor, input({ kind: 'excel' }));
    expect(t.inserted[0]).toMatchObject({ kind: 'excel' });
  });

  it('autoClose gọi write đóng đúng ticket vừa tạo và markClosed', async () => {
    const t = setup(created({ 'helpdesk.ticket/write': () => true }));
    const r = await t.svc.create(actor, input({ kind: 'excel', autoClose: true, logNote: 'x' }));
    expect(r).toMatchObject({ odooId: 55, closed: true, warning: '' });
    expect(t.calls.find((c) => c.key === 'helpdesk.ticket/write')?.args).toEqual([[55], { close_by: 7, stage_id: 1 }]);
    expect(t.log.indexOf('helpdesk.ticket/write')).toBeGreaterThan(t.log.indexOf('mail.message/create'));
    expect(t.closedMarks).toEqual([[55]]);
  });

  it('autoClose lỗi chỉ là cảnh báo, không ném, không tạo lại', async () => {
    const t = setup(created({ 'helpdesk.ticket/write': NET }));
    const r = await t.svc.create(actor, input({ autoClose: true }));
    expect(r.closed).toBe(false);
    expect(r.warning).toContain('Đã tạo ticket TICKET/0055 nhưng chưa đóng được: ');
    expect(t.count('helpdesk.ticket/create')).toBe(1);
    expect(t.closedMarks).toEqual([]);
  });

  it('autoClose false không đóng', async () => {
    const t = setup(created());
    const r = await t.svc.create(actor, input());
    expect(r.closed).toBe(false);
    expect(t.count('helpdesk.ticket/write')).toBe(0);
  });

  it('no image and no log note: no attachment nor message', async () => {
    const t = setup(created());
    await t.svc.create(actor, input());
    expect(t.count('ir.attachment/create') + t.count('mail.message/create')).toBe(0);
  });
});

describe('Ts24TicketService quyền', () => {
  it('actor without ts24.use is forbidden', async () => {
    const t = setup(created());
    const nobody = { ...actor, id: '' };
    await expect(t.svc.lookup(nobody, ['1'])).rejects.toBeInstanceOf(ForbiddenError);
    await expect(t.svc.create(nobody, input())).rejects.toBeInstanceOf(ForbiddenError);
    expect(t.calls).toHaveLength(0);
  });

  it('allowed actor passes', async () => {
    const t = setup(created());
    await expect(t.svc.create(actor, input())).resolves.toMatchObject({ odooId: 55 });
  });
});
