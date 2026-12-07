import type { Sql } from '../client';

export type Ts24SessionRow = {
  userId: string;
  sessionIdEnc: string;
  odooUid: number;
  odooLogin: string;
  odooName: string;
  checkedAt: string;
};

/** Chỉ đọc/ghi ts24_session (session_id đã mã hóa). Luật nằm ở Service. */
export class Ts24SessionRepository {
  constructor(private readonly sql: Sql) {}

  async get(userId: string): Promise<Ts24SessionRow | null> {
    const [r] = await this.sql<Ts24SessionRow[]>`
      select user_id as "userId", session_id_enc as "sessionIdEnc", odoo_uid as "odooUid",
             odoo_login as "odooLogin", odoo_name as "odooName", checked_at as "checkedAt"
      from ts24_session where user_id = ${userId}`;
    return r ?? null;
  }

  /** Ghi đè phiên cũ, đặt lại created_at và checked_at. */
  async upsert(row: Omit<Ts24SessionRow, 'checkedAt'>): Promise<void> {
    await this.sql`
      insert into ts24_session (user_id, session_id_enc, odoo_uid, odoo_login, odoo_name)
      values (${row.userId}, ${row.sessionIdEnc}, ${row.odooUid}, ${row.odooLogin}, ${row.odooName})
      on conflict (user_id) do update set
        session_id_enc = excluded.session_id_enc, odoo_uid = excluded.odoo_uid,
        odoo_login = excluded.odoo_login, odoo_name = excluded.odoo_name,
        created_at = now(), checked_at = now()`;
  }

  async touch(userId: string): Promise<void> {
    await this.sql`update ts24_session set checked_at = now() where user_id = ${userId}`;
  }

  async deleteByUser(userId: string): Promise<void> {
    await this.sql`delete from ts24_session where user_id = ${userId}`;
  }

  /** Chỉ xóa khi còn đúng phiên đó, để lệnh cũ không xóa phiên đăng nhập lại. */
  async deleteIfMatches(userId: string, sessionIdEnc: string): Promise<void> {
    await this.sql`
      delete from ts24_session where user_id = ${userId} and session_id_enc = ${sessionIdEnc}`;
  }
}
