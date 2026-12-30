import { afterAll, describe, expect, it } from 'vitest';
import type { Sql } from '../client';
import { adminSql, inRollback } from '../test/db';
import { Ts24SessionRepository } from './ts24-session.repository';
import { Ts24TemplateRepository } from './ts24-template.repository';
import { Ts24TicketRepository } from './ts24-ticket.repository';

afterAll(async () => {
  await adminSql().end();
});

async function someUser(tx: Sql) {
  const [u] = await tx<{ id: string }[]>`
    select id from app_user where deleted_at is null order by created_at limit 1`;
  return u!.id;
}

const row = (userId: string, sid: string) => ({
  userId,
  sessionIdEnc: sid,
  odooUid: 7,
  odooLogin: 'a@ts24.vn',
  odooName: 'A',
});

describe('Ts24SessionRepository', () => {
  it('upsert lần 2 ghi đè lần 1', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24SessionRepository(tx);
      const me = await someUser(tx);
      await repo.upsert(row(me, 'enc-1'));
      await repo.upsert({ ...row(me, 'enc-2'), odooUid: 9 });
      expect(await repo.get(me)).toMatchObject({ userId: me, sessionIdEnc: 'enc-2', odooUid: 9 });
    });
  });

  it('get trả null khi chưa có', async () => {
    await inRollback(adminSql(), async (tx) => {
      expect(await new Ts24SessionRepository(tx).get(await someUser(tx))).toBeNull();
    });
  });

  it('deleteIfMatches: sid cũ không xóa phiên mới, sid đúng thì xóa', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24SessionRepository(tx);
      const me = await someUser(tx);
      await repo.upsert(row(me, 'enc-1'));
      await repo.upsert(row(me, 'enc-2'));
      await repo.deleteIfMatches(me, 'enc-1');
      expect((await repo.get(me))?.sessionIdEnc).toBe('enc-2');
      await repo.deleteIfMatches(me, 'enc-2');
      expect(await repo.get(me)).toBeNull();
    });
  });

  it('touch đổi checkedAt; deleteByUser xóa', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24SessionRepository(tx);
      const me = await someUser(tx);
      await repo.upsert(row(me, 'enc-1'));
      await tx`update ts24_session set checked_at = now() - interval '1 hour' where user_id = ${me}`;
      const before = (await repo.get(me))!.checkedAt;
      await repo.touch(me);
      expect((await repo.get(me))!.checkedAt > before).toBe(true);
      await repo.deleteByUser(me);
      expect(await repo.get(me)).toBeNull();
    });
  });

  it('xóa cứng app_user thì mất cả phiên lẫn template', async () => {
    await inRollback(adminSql(), async (tx) => {
      const [t] = await tx<{ id: string }[]>`select id from team order by sort_order limit 1`;

      // Trigger chặn xóa cứng; tắt trong transaction thử (rollback) để kiểm cascade.
      await tx`alter table app_user disable trigger app_user_block_delete`;
      const [u] = await tx<{ id: string }[]>`
        insert into app_user (email, full_name, role, team_id)
        values ('tmp-ts24@x.vn', 'Tmp', 'staff', ${t!.id}) returning id`;
      const id = u!.id;
      await new Ts24SessionRepository(tx).upsert(row(id, 'enc-1'));
      await new Ts24TemplateRepository(tx).upsert(id, 'ticket', { a: 1 });
      await tx`delete from app_user where id = ${id}`;
      expect(await new Ts24SessionRepository(tx).get(id)).toBeNull();
      expect(await new Ts24TemplateRepository(tx).list(id)).toEqual([]);
    });
  });
});

describe('Ts24TemplateRepository', () => {
  it('upsert hai kind rồi list ra 2 dòng; upsert lại ghi đè', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24TemplateRepository(tx);
      const me = await someUser(tx);
      await repo.upsert(me, 'ticket', { v: 1 });
      await repo.upsert(me, 'email', { v: 2 });
      await repo.upsert(me, 'ticket', { v: 3 });
      const list = await repo.list(me);
      expect(list).toHaveLength(2);
      expect(list.find((x) => x.kind === 'ticket')?.data).toEqual({ v: 3 });
    });
  });
});

describe('Ts24TicketRepository', () => {
  const t = (userId: string, odooId: number) => ({
    userId,
    odooId,
    mst: '0101234567',
    kenh: 'C' as const,
    title: 'Tiêu đề',
    kind: 'image' as const,
    noiDung: '',
    draft: null,
  });

  it('ownedOpen chỉ trả id của chính người đó; markClosed loại id khỏi ownedOpen', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24TicketRepository(tx);
      const me = await someUser(tx);
      const [other] = await tx<{ id: string }[]>`
        select id from app_user where deleted_at is null and id <> ${me} limit 1`;
      await repo.insert(t(me, 1001));
      await repo.insert(t(me, 1002));
      expect((await repo.ownedOpen(me, [1001, 1002, 9999])).sort()).toEqual([1001, 1002]);
      expect(await repo.ownedOpen(other!.id, [1001])).toEqual([]);
      await repo.markClosed(me, [1001]);
      expect(await repo.ownedOpen(me, [1001, 1002])).toEqual([1002]);
      const [r] = await tx<{ status: string; closed_at: Date | null }[]>`
        select status, closed_at from ts24_ticket where odoo_id = 1001`;
      expect(r!.status).toBe('closed');
      expect(r!.closed_at).not.toBeNull();
    });
  });

  it('markClosed không đóng ticket của người khác', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24TicketRepository(tx);
      const me = await someUser(tx);
      const [other] = await tx<{ id: string }[]>`
        select id from app_user where deleted_at is null and id <> ${me} limit 1`;
      await repo.insert(t(me, 1003));
      await repo.markClosed(other!.id, [1003]);
      expect(await repo.ownedOpen(me, [1003])).toEqual([1003]);
    });
  });

  it('setNames lưu tên; insert trùng odoo_id lỗi', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24TicketRepository(tx);
      const me = await someUser(tx);
      await repo.insert(t(me, 1004));
      await repo.setNames(me, { 1004: 'TICKET/0001' });
      const [r] = await tx<{ name: string }[]>`select name from ts24_ticket where odoo_id = 1004`;
      expect(r!.name).toBe('TICKET/0001');
      await expect(repo.insert(t(me, 1004))).rejects.toThrow();
    });
  });

  it('setNames không ghi đè tên đã lưu', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24TicketRepository(tx);
      const me = await someUser(tx);
      await repo.insert(t(me, 1006));
      await repo.setNames(me, { 1006: 'TICKET/0001' });
      await repo.setNames(me, { 1006: 'TICKET/9999' });
      const [r] = await tx<{ name: string }[]>`select name from ts24_ticket where odoo_id = 1006`;
      expect(r!.name).toBe('TICKET/0001');
    });
  });

  it('markClosed và setNames ghi cả lô bằng một câu, mỗi dòng đúng giá trị của nó, bỏ qua dòng người khác', async () => {
    await inRollback(adminSql(), async (tx) => {
      let queries = 0;
      const counted = new Proxy(tx, {
        apply: (fn, self, args) => (queries++, Reflect.apply(fn, self, args)),
      });
      const repo = new Ts24TicketRepository(tx);
      const batch = new Ts24TicketRepository(counted);
      const me = await someUser(tx);
      const [other] = await tx<{ id: string }[]>`
        select id from app_user where deleted_at is null and id <> ${me} limit 1`;
      for (const id of [1020, 1021]) await repo.insert(t(me, id));
      await repo.insert(t(other!.id, 1022));

      await batch.setNames(me, { 1020: 'TICKET/20', 1021: 'TICKET/21', 1022: 'TICKET/22' });
      await batch.markClosed(me, [1020, 1021, 1022], { 1020: '2026-11-01T00:00:00Z' });
      expect(queries).toBe(2);

      const rows = await tx<{ id: number; name: string; status: string; closed: string | null; now: string }[]>`
        select odoo_id as id, name, status, closed_at as closed, now() as now from ts24_ticket
        where odoo_id in (1020, 1021, 1022) order by odoo_id`;
      expect(rows.map((r) => [r.id, r.name, r.status])).toEqual([
        [1020, 'TICKET/20', 'closed'],
        [1021, 'TICKET/21', 'closed'],
        [1022, '', 'created'],
      ]);
      expect(new Date(rows[0]!.closed!).toISOString()).toBe('2026-11-01T00:00:00.000Z');
      expect(rows[1]!.closed).toEqual(rows[1]!.now); // thiếu closedAt: giờ hiện tại
      expect(rows[2]!.closed).toBeNull();

      await batch.setNames(me, {});
      await batch.markClosed(me, []);
      expect(queries).toBe(2);
    });
  });

  it('setNames bỏ qua tên trống hoặc false (Odoo), vẫn lưu tên khác trong lô', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24TicketRepository(tx);
      const me = await someUser(tx);
      for (const id of [1030, 1031]) await repo.insert(t(me, id));
      await repo.setNames(me, { 1030: false as unknown as string, 1031: 'TICKET/31' });
      const rows = await tx<{ name: string }[]>`
        select name from ts24_ticket where odoo_id in (1030, 1031) order by odoo_id`;
      expect(rows.map((r) => r.name)).toEqual(['', 'TICKET/31']);
    });
  });

  it('insert lưu noiDung và draft', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24TicketRepository(tx);
      const me = await someUser(tx);
      const draft = { kenh1: 'a', kenh2: 'b', phanLoai: 'c', count: 2 as const };
      await repo.insert({ ...t(me, 1005), noiDung: 'Nội dung', draft });
      const [r] = await tx<{ noi_dung: string; draft: unknown }[]>`
        select noi_dung, draft from ts24_ticket where odoo_id = 1005`;
      expect(r).toEqual({ noi_dung: 'Nội dung', draft });
    });
  });

  it('listMine trả ticket mở và ticket đóng trong khoảng', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24TicketRepository(tx);
      const me = await someUser(tx);
      for (const id of [1006, 1007, 1008]) await repo.insert(t(me, id));
      await tx`update ts24_ticket set created_at = now() - interval '3 days' where odoo_id = 1006`;
      await tx`update ts24_ticket set created_at = now() - interval '2 days' where odoo_id = 1007`;
      await tx`update ts24_ticket set created_at = now() - interval '1 days' where odoo_id = 1008`;
      const day = 86_400_000;
      await repo.markClosed(me, [1006], { 1006: new Date(Date.now() - 10 * day).toISOString() });
      await repo.markClosed(me, [1007], { 1007: new Date(Date.now() - day).toISOString() });
      const rows = await repo.listMine(me, new Date(Date.now() - 7 * day));
      expect(rows.map((r) => r.odooId)).toEqual([1008, 1007]);
      expect(rows.map((r) => r.status)).toEqual(['created', 'closed']);
    });
  });

  it('recentEmails chỉ trả ticket email của chính người đó từ mốc thời gian', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24TicketRepository(tx);
      const me = await someUser(tx);
      const [other] = await tx<{ id: string }[]>`
        select id from app_user where deleted_at is null and id <> ${me} limit 1`;
      const mail = (userId: string, odooId: number, title: string) => ({ ...t(userId, odooId), kind: 'email' as const, title });
      await repo.insert(mail(me, 1010, 'Mới'));
      await repo.insert(mail(me, 1011, 'Cũ'));
      await repo.insert(mail(other!.id, 1012, 'Người khác'));
      await repo.insert(t(me, 1013));
      await tx`update ts24_ticket set created_at = now() - interval '8 days' where odoo_id = 1011`;
      expect(await repo.recentEmails(me, new Date(Date.now() - 7 * 86_400_000))).toEqual([{ mst: '0101234567', title: 'Mới' }]);
    });
  });

  it('markClosed dùng closedAt khi có', async () => {
    await inRollback(adminSql(), async (tx) => {
      const repo = new Ts24TicketRepository(tx);
      const me = await someUser(tx);
      await repo.insert(t(me, 1009));
      await repo.markClosed(me, [1009], { 1009: '2026-11-01T00:00:00Z' });
      const [r] = await tx<{ closed_at: string }[]>`select closed_at from ts24_ticket where odoo_id = 1009`;
      expect(new Date(r!.closed_at).toISOString()).toBe('2026-11-01T00:00:00.000Z');
    });
  });
});
