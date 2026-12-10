import type { Ts24SessionRow } from '@ts24-htkh/db';
import type { CurrentUser } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { Ts24AuthError, ValidationError } from '../../errors';
import type { OdooClient } from '../../integrations/ts24/odoo-client';
import type { Ts24TemplateStore, TeamStore, UserStore } from '../../unit-of-work';
import type { Ts24SessionService } from './ts24-session.service';
import { Ts24TemplateService } from './ts24-template.service';

const staff: CurrentUser = {
  id: 'u1', email: 'nv@example.com', fullName: 'Nguyễn Văn An', role: 'staff', teamId: 't1', avatarKey: null,
};
const head: CurrentUser = { ...staff, id: 'u2', role: 'head', fullName: 'Lê Trưởng Phòng' };
const ROW = { odooUid: 7, odooName: 'An Odoo' } as Ts24SessionRow;

type Call = { model: string; method: string; args: unknown[]; kwargs: Record<string, unknown> };

function setup(opts: { loggedIn?: boolean; shortName?: string; dup?: string[]; rows?: { id: number; name: string }[] } = {}) {
  const calls: Call[] = [];
  let running = 0;
  let maxRunning = 0;
  const odoo = {
    callKw: async (_sid: string, model: string, method: string, args: unknown[], kwargs: Record<string, unknown> = {}) => {
      calls.push({ model, method, args, kwargs });
      running++;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      const cond = (args[0] as unknown[][])[0] as string[] | undefined;
      if (!cond) return opts.rows ?? [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
      if (cond[2] && opts.dup?.includes(cond[2])) return [{ id: 1, name: cond[2] }, { id: 2, name: cond[2] }];
      return [{ id: 100, name: cond[2] }];
    },
  } as unknown as OdooClient;
  const session = {
    withSession: async (_a: CurrentUser, fn: (sid: string, row: Ts24SessionRow) => Promise<unknown>) => {
      if (opts.loggedIn === false) throw new Ts24AuthError();
      return fn('abc123', ROW);
    },
  } as unknown as Ts24SessionService;
  const saved: unknown[] = [];
  const templates: Ts24TemplateStore = {
    list: async () => [],
    upsert: async (...a) => void saved.push(a),
  };
  const users = {
    listActive: async () => [{ id: 'u2', role: 'head', full_name: 'Lê Trưởng Phòng' }],
  } as unknown as UserStore;
  const teams = {
    list: async () => [{ id: 't1', short_name: opts.shortName ?? 'TaxOnline' }],
  } as unknown as TeamStore;
  const svc = new Ts24TemplateService({ session, odoo: () => odoo, templates, users, teams });
  return { svc, calls, saved, maxRunning: () => maxRunning };
}

describe('Ts24TemplateService', () => {
  it('settings chạy lệnh Odoo song song', async () => {
    const t = setup();
    const r = await t.svc.settings(staff);
    expect(t.maxRunning()).toBeGreaterThan(1);
    expect(r.auto.abbrev).toBe('NVAN');
    expect(r.auto.user).toEqual({ id: 7, name: 'An Odoo' });
    expect(r.auto.subject).toEqual({ id: 100, name: 'TaxOnline | Thuế điện tử' });
  });

  it('Trưởng phòng: teamHead = user, không tìm res.users', async () => {
    const t = setup();
    const r = await t.svc.settings(head);
    expect(r.auto.teamHead).toEqual(r.auto.user);
    expect(t.calls.some((c) => c.model === 'res.users')).toBe(false);
  });

  it('Nhân viên: tìm Trưởng phòng theo họ tên', async () => {
    const t = setup();
    const r = await t.svc.settings(staff);
    expect(t.calls.find((c) => c.model === 'res.users')?.args).toEqual([[['name', '=', 'Lê Trưởng Phòng']]]);
    expect(r.auto.teamHead).toEqual({ id: 100, name: 'Lê Trưởng Phòng' });
  });

  it('tên trả 2 kết quả thì null', async () => {
    const t = setup({ dup: ['Hỗ trợ kỹ thuật'] });
    const r = await t.svc.settings(staff);
    expect(r.auto.team).toBeNull();
    expect(r.auto.subCategory).toBeNull();
    expect(r.auto.tag).not.toBeNull();
  });

  it('team không khớp short_name: subject null, không gọi helpdesk.sub.type', async () => {
    const t = setup({ shortName: 'Khac' });
    const r = await t.svc.settings(staff);
    expect(r.auto.subject).toBeNull();
    expect(t.calls.some((c) => c.model === 'helpdesk.sub.type')).toBe(false);
  });

  it('settings không còn nạp toàn bộ ticketType/tag', async () => {
    const t = setup();
    const r = await t.svc.settings(staff);
    expect(t.calls.some((c) => (c.args[0] as unknown[]).length === 0)).toBe(false);
    expect(r).not.toHaveProperty('ticketTypes');
    expect(r).not.toHaveProperty('tags');
  });

  it('options sắp theo tên, limit 501', async () => {
    const t = setup();
    const r = await t.svc.options(staff, 'ticketType');
    expect(t.calls[0]).toEqual({
      model: 'helpdesk.ticket.type',
      method: 'search_read',
      args: [[]],
      kwargs: { fields: ['name'], order: 'name', limit: 501 },
    });
    expect(r).toEqual({ items: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }], truncated: false });
  });

  it('options truncated khi 501 dòng', async () => {
    const rows = Array.from({ length: 501 }, (_, i) => ({ id: i, name: `n${i}` }));
    const r = await setup({ rows }).svc.options(staff, 'tag');
    expect(r.items).toHaveLength(500);
    expect(r.truncated).toBe(true);
  });

  it('options: chặn khi không có quyền ts24.use, cho khi có', async () => {
    const t = setup();
    await expect(t.svc.options({ ...staff, id: '' }, 'team')).rejects.toThrow();
    await expect(t.svc.options(staff, 'team')).resolves.toBeDefined();
  });

  it('search dùng model theo field, limit 10', async () => {
    const t = setup();
    await t.svc.search(staff, 'team', 'abc');
    expect(t.calls[0]).toMatchObject({ model: 'helpdesk.team', kwargs: { limit: 10 } });
  });

  it('save thiếu Team: ValidationError, không ghi DB', async () => {
    const t = setup();
    const data = { ticketType: { id: 1, name: 'a' }, tag: { id: 1, name: 'a' }, team: null, teamHead: null, user: null,
      subject: null, category: null, subCategory: null, manual: [] };
    await expect(t.svc.save(staff, 'email', data)).rejects.toThrow(new ValidationError('Vui lòng chọn Ticket Type, Tags và Team'));
    expect(t.saved).toHaveLength(0);
  });

  it('save hợp lệ ghi DB', async () => {
    const t = setup();
    const p = { id: 1, name: 'a' };
    const data = { ticketType: p, tag: p, team: p, teamHead: null, user: null, subject: null, category: null, subCategory: null, manual: [] };
    await t.svc.save(staff, 'email', data);
    expect(t.saved).toEqual([['u1', 'email', data]]);
  });

  it('không có phiên: Ts24AuthError', async () => {
    const t = setup({ loggedIn: false });
    await expect(t.svc.settings(staff)).rejects.toBeInstanceOf(Ts24AuthError);
    await expect(t.svc.search(staff, 'team', 'x')).rejects.toBeInstanceOf(Ts24AuthError);
  });
});
