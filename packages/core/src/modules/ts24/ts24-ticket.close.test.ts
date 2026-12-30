import type { Ts24SessionRow } from '@ts24-htkh/db';
import type { CurrentUser } from '@ts24-htkh/shared';
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Ts24AuthError } from '../../errors';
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
type Handler = (args: unknown[], kwargs: Record<string, unknown>) => unknown;

/** `open` = ticket của actor đang ở trạng thái created; id khác (của người khác, đã đóng) không có trong đó. */
function setup(routes: Record<string, Handler>, open: number[], failMark = false) {
  const calls: { key: string; args: unknown[]; kwargs: Record<string, unknown> }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    const key = url.replace(`${BASE}/web/dataset/call_kw/`, '');
    const { args, kwargs } = JSON.parse(init.body as string).params;
    calls.push({ key, args, kwargs });
    const h = routes[key];
    if (!h) throw new Error(`lệnh lạ ${key}`);
    const r = h(args, kwargs);
    return r instanceof Response ? r : json({ result: r });
  }) as unknown as typeof globalThis.fetch;
  const odoo = new OdooClient({ baseUrl: BASE, db: 'db1', fetch });
  const rows = new Map<string, Ts24SessionRow>([[actor.id, {
    userId: actor.id, sessionIdEnc: sealSessionId(KEY, 'abc123'), odooUid: 7, odooLogin: actor.email,
    odooName: 'NV', checkedAt: '2026-12-07T00:00:00.000Z',
  }]]);
  const sessions = {
    get: async (id: string) => rows.get(id) ?? null,
    deleteIfMatches: async (id: string, enc: string) => {
      if (rows.get(id)?.sessionIdEnc === enc) rows.delete(id);
    },
  } as unknown as Ts24SessionStore;
  const session = new Ts24SessionService({ odoo: () => odoo, sessions, uow: {} as UnitOfWork, sessionKey: () => KEY });
  const closed: number[] = [];
  const names: Record<number, string>[] = [];
  const tickets = {
    ownedOpen: async (_u: string, ids: number[]) => ids.filter((i) => open.includes(i)),
    markClosed: async (_u: string, ids: number[]) => {
      if (failMark) throw new Error('update ts24_ticket failed');
      closed.push(...ids);
    },
    setNames: async (_u: string, n: Record<number, string>) => void names.push({ ...n }),
  } as unknown as Ts24TicketStore;
  const svc = new Ts24TicketService({ session, odoo: () => odoo, tickets, templates: {} as TemplateStore, audit: {} as never });
  return { svc, calls, closed, names, rows };
}

const ok = (over: Record<string, Handler> = {}): Record<string, Handler> => ({
  'helpdesk.ticket/write': () => true,
  'helpdesk.ticket/read': (args) => (args[0] as number[]).map((id) => ({ id, name: `TICKET/${id}` })),
  ...over,
});

describe('Ts24TicketService.close', () => {
  it('close: one write for many ids with close_by = odoo uid and stage 1', async () => {
    const t = setup(ok(), [1, 2, 3]);
    const r = await t.svc.close(actor, [1, 2, 3]);
    const writes = t.calls.filter((c) => c.key === 'helpdesk.ticket/write');
    expect(writes).toHaveLength(1);
    expect(writes[0]?.args).toEqual([[1, 2, 3], { close_by: 7, stage_id: 1 }]);
    expect(t.closed).toEqual([1, 2, 3]);
    expect(r).toEqual({ closed: [1, 2, 3], names: { 1: 'TICKET/1', 2: 'TICKET/2', 3: 'TICKET/3' } });
    expect(t.names).toEqual([{ 1: 'TICKET/1', 2: 'TICKET/2', 3: 'TICKET/3' }]);
  });

  it('close: ids of another user are ignored', async () => {
    const t = setup(ok(), [1]);
    const r = await t.svc.close(actor, [1, 99]);
    expect(t.calls.find((c) => c.key === 'helpdesk.ticket/write')?.args[0]).toEqual([1]);
    expect(r.closed).toEqual([1]);
  });

  it('close: already closed ids are skipped', async () => {
    const t = setup(ok(), []);
    const r = await t.svc.close(actor, [5, 6]);
    expect(r).toEqual({ closed: [], names: {} });
    expect(t.calls).toHaveLength(0);
    expect(t.closed).toEqual([]);
  });

  it('close: write failure marks nothing closed', async () => {
    const t = setup(ok({ 'helpdesk.ticket/write': () => json({ error: { code: 100, message: 'Odoo Session Expired', data: {} } }) }), [1, 2]);
    await expect(t.svc.close(actor, [1, 2])).rejects.toBeInstanceOf(Ts24AuthError);
    expect(t.closed).toEqual([]);
    expect(t.calls.some((c) => c.key === 'helpdesk.ticket/read')).toBe(false);
  });

  it('close: name read failure is swallowed', async () => {
    const t = setup(ok({ 'helpdesk.ticket/read': () => json({ error: { code: 200, message: 'boom', data: {} } }) }), [1]);
    await expect(t.svc.close(actor, [1])).resolves.toEqual({ closed: [1], names: {} });
    expect(t.closed).toEqual([1]);
  });

  it('close: markClosed DB failure after Odoo write still reports closed', async () => {
    const t = setup(ok(), [1, 2], true);
    await expect(t.svc.close(actor, [1, 2])).resolves.toEqual({ closed: [1, 2], names: { 1: 'TICKET/1', 2: 'TICKET/2' } });
  });
});
