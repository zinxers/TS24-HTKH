import type { Sql } from '../client';

export interface Ts24TicketInsert {
  userId: string;
  odooId: number;
  mst: string;
  kenh: 'C' | 'PI';
  title: string;
  kind: 'image';
}

/** Chỉ đọc/ghi ts24_ticket; kiểm dữ liệu nằm ở Service. */
export class Ts24TicketRepository {
  constructor(private readonly sql: Sql) {}

  async insert(r: Ts24TicketInsert): Promise<void> {
    await this.sql`
      insert into ts24_ticket (user_id, odoo_id, mst, kenh, title, kind)
      values (${r.userId}, ${r.odooId}, ${r.mst}, ${r.kenh}, ${r.title}, ${r.kind})`;
  }

  async setName(userId: string, odooId: number, name: string): Promise<void> {
    await this.sql`
      update ts24_ticket set name = ${name} where user_id = ${userId} and odoo_id = ${odooId}`;
  }

  /** Id thuộc người đó và chưa đóng. */
  async ownedOpen(userId: string, odooIds: number[]): Promise<number[]> {
    if (odooIds.length === 0) return [];
    const rows = await this.sql<{ odooId: number }[]>`
      select odoo_id as "odooId" from ts24_ticket
      where user_id = ${userId} and status = 'created' and odoo_id in ${this.sql(odooIds)}`;
    return rows.map((r) => r.odooId);
  }

  async markClosed(userId: string, odooIds: number[]): Promise<void> {
    if (odooIds.length === 0) return;
    await this.sql`
      update ts24_ticket set status = 'closed', closed_at = now()
      where user_id = ${userId} and odoo_id in ${this.sql(odooIds)}`;
  }
}
