import type { Ts24TicketDraft, Ts24TicketRow } from '@ts24-htkh/shared';
import type { Sql } from '../client';

export interface Ts24TicketInsert {
  userId: string;
  odooId: number;
  mst: string;
  kenh: 'C' | 'PI';
  title: string;
  kind: 'image' | 'excel' | 'email';
  noiDung: string;
  draft: Ts24TicketDraft | null;
}

/** Chỉ đọc/ghi ts24_ticket; kiểm dữ liệu nằm ở Service. */
export class Ts24TicketRepository {
  constructor(private readonly sql: Sql) {}

  async insert(r: Ts24TicketInsert): Promise<void> {
    await this.sql`
      insert into ts24_ticket (user_id, odoo_id, mst, kenh, title, kind, noi_dung, draft)
      values (${r.userId}, ${r.odooId}, ${r.mst}, ${r.kenh}, ${r.title}, ${r.kind}, ${r.noiDung},
        ${r.draft === null ? null : this.sql.json(r.draft)})`;
  }

  /** `names`: odooId → tên. Chỉ ghi khi dòng chưa có tên: không ghi đè tên đã lưu. */
  async setNames(userId: string, names: Record<number, string>): Promise<void> {
    // Odoo trả false khi ô trống: bỏ qua để lần đồng bộ sau đọc lại.
    const ids = Object.keys(names).map(Number).filter((id) => names[id]);
    if (ids.length === 0) return;
    await this.sql`
      update ts24_ticket t set name = v.name
      from unnest(${ids}::int[], ${ids.map((id) => names[id]!)}::text[]) as v(id, name)
      where t.user_id = ${userId} and t.odoo_id = v.id and t.name = ''`;
  }

  /** Id thuộc người đó và chưa đóng. */
  async ownedOpen(userId: string, odooIds: number[]): Promise<number[]> {
    if (odooIds.length === 0) return [];
    const rows = await this.sql<{ odooId: number }[]>`
      select odoo_id as "odooId" from ts24_ticket
      where user_id = ${userId} and status = 'created' and odoo_id in ${this.sql(odooIds)}`;
    return rows.map((r) => r.odooId);
  }

  /** Ticket đang mở và ticket đóng từ closedSince, mới nhất trước. */
  async listMine(userId: string, closedSince: Date): Promise<Ts24TicketRow[]> {
    return this.sql<Ts24TicketRow[]>`
      select odoo_id as "odooId", name, title, noi_dung as "noiDung", draft, status,
        created_at as "createdAt", closed_at as "closedAt"
      from ts24_ticket
      where user_id = ${userId}
        and (status = 'created' or closed_at >= ${closedSince.toISOString()})
      order by created_at desc`;
  }

  /** MST và tiêu đề các ticket email người đó tạo từ `since`. */
  async recentEmails(userId: string, since: Date): Promise<{ mst: string; title: string }[]> {
    return this.sql<{ mst: string; title: string }[]>`
      select distinct mst, title from ts24_ticket
      where user_id = ${userId} and kind = 'email' and created_at >= ${since.toISOString()}`;
  }

  /** closedAt: thời điểm đóng thật theo TS24 (odooId → ISO); thiếu thì dùng now(). */
  async markClosed(
    userId: string,
    odooIds: number[],
    closedAt: Record<number, string> = {},
  ): Promise<void> {
    if (odooIds.length === 0) return;
    await this.sql`
      update ts24_ticket t set status = 'closed', closed_at = coalesce(v.at, now())
      from unnest(${odooIds}::int[], ${odooIds.map((id) => closedAt[id] ?? null)}::timestamptz[]) as v(id, at)
      where t.user_id = ${userId} and t.odoo_id = v.id`;
  }
}
