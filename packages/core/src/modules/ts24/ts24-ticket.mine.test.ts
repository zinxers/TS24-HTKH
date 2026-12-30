import type { Ts24SessionRow } from '@ts24-htkh/db';
import type { CurrentUser, Ts24TicketRow } from '@ts24-htkh/shared';
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ForbiddenError, ValidationError } from '../../errors';
import { OdooClient } from '../../integrations/ts24/odoo-client';
import { sealSessionId } from '../../integrations/ts24/session-crypto';
import type { Ts24SessionStore, Ts24TicketStore, UnitOfWork } from '../../unit-of-work';
import { Ts24SessionService } from './ts24-session.service';
import type { TemplateStore } from '../reports/template-store';
import { Ts24TicketService } from './ts24-ticket.service';

const BASE = 'https://ts24.test';
const KEY = randomBytes(32);
const DAY = 86_400_000;
const actor: CurrentUser = {
  id: '00000000-0000-4000-8000-000000000001', email: 'nv@example.com', fullName: 'Nhân viên', role: 'staff',
  teamId: 't1', avatarKey: null,
};
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
type Handler = (args: unknown[], kwargs: Record<string, unknown>) => unknown;

const row = (odooId: number, over: Partial<Ts24TicketRow> = {}): Ts24TicketRow => ({
  odooId, name: `TICKET/${odooId}`, title: 'T', noiDung: 'N', draft: null, status: 'created',
  createdAt: '2026-12-08T00:00:00.000Z', closedAt: null, ...over,
});

function setup(routes: Record<string, Handler>, initial: Ts24TicketRow[] = []) {
  const calls: { key: string; args: unknown[]; kwargs: Record<string, unknown> }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    const key = url.replace(`${BASE}/web/dataset/call_kw/`, '');
    const { args, kwargs } = JSON.parse(init.body as string).params;
    calls.push({ key, args, kwargs });
    const h = routes[key];
    if (!h) throw new Error(`lệnh lạ ${key}`);
    return json({ result: await h(args, kwargs) });
  }) as unknown as typeof globalThis.fetch;
  const odoo = new OdooClient({ baseUrl: BASE, db: 'db1', fetch });
  const srows = new Map<string, Ts24SessionRow>();
  srows.set(actor.id, {
    userId: actor.id, sessionIdEnc: sealSessionId(KEY, 'abc123'), odooUid: 7, odooLogin: actor.email,
    odooName: 'NV', checkedAt: '2026-12-07T00:00:00.000Z',
  });
  const sessions = {
    get: async (id: string) => srows.get(id) ?? null,
    deleteIfMatches: async () => undefined,
  } as unknown as Ts24SessionStore;
  const session = new Ts24SessionService({ odoo: () => odoo, sessions, uow: {} as UnitOfWork, sessionKey: () => KEY });

  let db = [...initial];
  const since: Date[] = [];
  const closed: [string, number[], Record<number, string> | undefined][] = [];
  const named: [string, Record<number, string>][] = [];
  const tickets = {
    setNames: async (u: string, names: Record<number, string>) => {
      named.push([u, { ...names }]);
      db = db.map((r) => (names[r.odooId] && !r.name ? { ...r, name: names[r.odooId]! } : r));
    },
    listMine: async (_u: string, s: Date) => {
      since.push(s);
      return db.map((r) => ({ ...r }));
    },
    markClosed: async (u: string, ids: number[], at?: Record<number, string>) => {
      closed.push([u, ids, at]);
      db = db.map((r) => (ids.includes(r.odooId) ? { ...r, status: 'closed', closedAt: at?.[r.odooId] ?? 'now' } : r));
    },
  } as unknown as Ts24TicketStore;
  const svc = new Ts24TicketService({ session, odoo: () => odoo, tickets, templates: {} as TemplateStore, audit: {} as never });
  return { svc, calls, since, closed, named };
}

describe('Ts24TicketService.mine', () => {
  it('mine sync=false không gọi odoo', async () => {
    const t = setup({}, [row(1), row(2, { status: 'closed', closedAt: '2026-12-07T00:00:00.000Z' })]);
    const before = Date.now();
    const r = await t.svc.mine(actor, { sync: false });
    expect(t.calls).toHaveLength(0);
    expect(r.synced).toEqual([]);
    expect(r.items.map((i) => [i.odooId, i.stage])).toEqual([[1, null], [2, null]]);
    const ms = t.since[0]!.getTime();
    expect(ms).toBeGreaterThanOrEqual(before - 7 * DAY - 5);
    expect(ms).toBeLessThanOrEqual(Date.now() - 7 * DAY + 5);
  });

  it('mine sync=true đánh dấu đóng stage 1 với close_date', async () => {
    const t = setup({
      'helpdesk.ticket/search_read': () => [
        { id: 1, stage_id: [1, 'Đã đóng'], close_date: '2026-12-08 03:04:05' },
        { id: 2, stage_id: [4, 'Đang xử lý'], close_date: false },
      ],
    }, [row(1), row(2)]);
    const r = await t.svc.mine(actor, { sync: true });
    expect(t.calls[0]).toMatchObject({ args: [[['id', 'in', [1, 2]]]], kwargs: { fields: ['stage_id', 'close_date', 'name'] } });
    expect(t.closed).toEqual([[actor.id, [1], { 1: '2026-12-08T03:04:05Z' }]]);
    expect(r.synced).toEqual(['TICKET/1']);
    expect(r.items).toMatchObject([
      { odooId: 1, status: 'closed', closedAt: '2026-12-08T03:04:05Z', stage: 'Đã đóng' },
      { odooId: 2, status: 'created', stage: 'Đang xử lý' },
    ]);
  });

  it('mine sync=true dùng giờ đồng bộ khi close_date false', async () => {
    const t = setup({
      'helpdesk.ticket/search_read': () => [{ id: 1, stage_id: [9, 'Closed'], close_date: false }],
    }, [row(1)]);
    const r = await t.svc.mine(actor, { sync: true });
    expect(t.closed).toEqual([[actor.id, [1], {}]]);
    expect(r.items[0]).toMatchObject({ status: 'closed', closedAt: 'now' });
  });

  it('mine sync=true đọc lại tên ticket còn trống, cả ticket đã đóng, không ghi lại closed_at', async () => {
    const t = setup({
      'helpdesk.ticket/search_read': () => [
        { id: 1, name: 'TICKET/77', stage_id: [4, 'Đang xử lý'], close_date: false },
        { id: 2, name: 'TICKET/78', stage_id: [1, 'Đã đóng'], close_date: false },
      ],
    }, [row(1, { name: '' }), row(2, { name: '', status: 'closed', closedAt: '2026-12-07T00:00:00.000Z' })]);
    const r = await t.svc.mine(actor, { sync: true });
    expect(t.named).toEqual([[actor.id, { 1: 'TICKET/77', 2: 'TICKET/78' }]]);
    expect(t.closed).toEqual([]);
    expect(r.synced).toEqual([]);
    expect(r.items.map((i) => [i.odooId, i.name, i.stage])).toEqual([[1, 'TICKET/77', 'Đang xử lý'], [2, 'TICKET/78', 'Đã đóng']]);
  });

  it('ticket đã đóng chưa có tên không chiếm chỗ đồng bộ của ticket đang mở', async () => {
    const closed = Array.from({ length: 50 }, (_, i) =>
      row(i + 1, { name: '', status: 'closed', closedAt: '2026-12-07T00:00:00.000Z' }));
    const t = setup({ 'helpdesk.ticket/search_read': () => [] }, [...closed, row(99)]);
    await t.svc.mine(actor, { sync: true });
    expect((t.calls[0]!.args[0] as [string, string, number[]][])[0]![2]).toContain(99);
  });

  it('mine ghi stage rỗng khi không thấy trên TS24; chỉ đọc 50 ticket mở mới nhất', async () => {
    const many = Array.from({ length: 52 }, (_, i) => row(i + 1));
    const t = setup({ 'helpdesk.ticket/search_read': () => [] }, many);
    const r = await t.svc.mine(actor, { sync: true });
    expect((t.calls[0]!.args[0] as [string, string, number[]][])[0]![2]).toHaveLength(50);
    expect(t.closed).toEqual([]);
    expect(r.items[0]!.stage).toBe('');
    expect(r.items[51]!.stage).toBeNull();
  });
});

const INFO = {
  ticket_type: [1, 'Chat HT (1700)'], tag_ids: [8, 9], team_id: [3, 'Team'], subject_id: [5, 'S'],
  category_id: [6, 'C'], sub_category_id: false,
};

describe('Ts24TicketService.info', () => {
  it('info đọc đủ 6 trường', async () => {
    const t = setup({
      'helpdesk.ticket/search_read': () => [INFO],
      'helpdesk.tags/search_read': () => [{ id: 8, name: 'Hỗ trợ sử dụng' }],
    });
    const r = await t.svc.info(actor, 'TICKET/123');
    expect(r).toEqual({
      ticketType: { id: 1, name: 'Chat HT (1700)' }, tag: { id: 8, name: 'Hỗ trợ sử dụng' }, team: { id: 3, name: 'Team' },
      subject: { id: 5, name: 'S' }, category: { id: 6, name: 'C' }, subCategory: null,
    });
    expect(t.calls[0]).toMatchObject({
      args: [[['name', '=', 'TICKET/123']]],
      kwargs: { fields: ['ticket_type', 'tag_ids', 'team_id', 'subject_id', 'category_id', 'sub_category_id'], limit: 1 },
    });
    expect(t.calls[1]).toMatchObject({ args: [[['id', '=', 8]]], kwargs: { fields: ['name'], limit: 1 } });
  });

  it('info theo số id, không tag thì tag null', async () => {
    const t = setup({ 'helpdesk.ticket/search_read': () => [{ ...INFO, tag_ids: [] }] });
    const r = await t.svc.info(actor, '123');
    expect(t.calls[0]).toMatchObject({ args: [[['id', '=', 123]]] });
    expect(t.calls).toHaveLength(1);
    expect(r.tag).toBeNull();
  });

  it('info báo lỗi khi không thấy', async () => {
    const t = setup({ 'helpdesk.ticket/search_read': () => [] });
    await expect(t.svc.info(actor, 'TICKET/9')).rejects.toThrow(new ValidationError('Không tìm thấy ticket TICKET/9 trên TS24'));
  });
});

describe('Ts24TicketService mine/info quyền', () => {
  it('tài khoản không có ts24.use bị chặn', async () => {
    const t = setup({}, [row(1)]);
    const nobody = { ...actor, id: '' };
    await expect(t.svc.mine(nobody, { sync: false })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(t.svc.info(nobody, '1')).rejects.toBeInstanceOf(ForbiddenError);
    expect(t.calls).toHaveLength(0);
    expect(t.since).toHaveLength(0);
  });

  it('tài khoản có ts24.use được phép', async () => {
    const t = setup({ 'helpdesk.ticket/search_read': () => [INFO], 'helpdesk.tags/search_read': () => [] });
    await expect(t.svc.mine(actor, { sync: false })).resolves.toEqual({ items: [], synced: [] });
    await expect(t.svc.info(actor, '1')).resolves.toMatchObject({ tag: null });
  });
});
