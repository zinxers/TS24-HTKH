import type { Sql } from '../client';

export type Ts24TemplateKind = 'ticket' | 'email';

/** Chỉ đọc/ghi ts24_template; kiểm dữ liệu nằm ở Service. */
export class Ts24TemplateRepository {
  constructor(private readonly sql: Sql) {}

  async list(userId: string): Promise<{ kind: Ts24TemplateKind; data: unknown }[]> {
    return this.sql<{ kind: Ts24TemplateKind; data: unknown }[]>`
      select kind, data from ts24_template where user_id = ${userId} order by kind`;
  }

  async upsert(userId: string, kind: Ts24TemplateKind, data: unknown): Promise<void> {
    await this.sql`
      insert into ts24_template (user_id, kind, data)
      values (${userId}, ${kind}, ${this.sql.json(data as never)})
      on conflict (user_id, kind) do update set data = excluded.data`;
  }
}
