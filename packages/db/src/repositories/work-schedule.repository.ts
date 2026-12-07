import type { SchedulePlan, YearMonth } from '@ts24-htkh/shared';
import type { Sql } from '../client';

export interface WorkScheduleRow {
  month: YearMonth;
  draft: SchedulePlan;
  published: SchedulePlan | null;
  version: number;
  updatedAt: string;
  publishedAt: string | null;
  publishedByName: string | null;
}

type Raw = {
  month: string;
  draft: SchedulePlan;
  published: SchedulePlan | null;
  version: number;
  updated_at: string;
  published_at: string | null;
  published_by_name: string | null;
};

const toRow = (r: Raw): WorkScheduleRow => ({
  month: r.month,
  draft: r.draft,
  published: r.published,
  version: r.version,
  updatedAt: r.updated_at,
  publishedAt: r.published_at,
  publishedByName: r.published_by_name,
});

/** Chỉ đọc/ghi work_schedule. Luật quyền, luật tạo tháng và so khớp version nằm ở Service. */
export class WorkScheduleRepository {
  constructor(private readonly sql: Sql) {}

  async find(month: YearMonth): Promise<WorkScheduleRow | null> {
    const rows = await this.sql<Raw[]>`
      select w.month, w.draft, w.published, w.version, w.updated_at, w.published_at,
             u.full_name as published_by_name
      from work_schedule w left join app_user u on u.id = w.published_by
      where w.month = ${month}`;
    return rows[0] ? toRow(rows[0]) : null;
  }

  /** Khóa tạo lịch tháng: các lần tạo chạy lần lượt. Chỉ có tác dụng trong transaction (nhả khi transaction kết thúc). */
  async lockCreate(): Promise<void> {
    await this.sql`select pg_advisory_xact_lock(hashtext('work_schedule.create'))`;
  }

  async latestMonth(): Promise<YearMonth | null> {
    const [r] = await this.sql<
      { month: string | null }[]
    >`select max(month) as month from work_schedule`;
    return r?.month ?? null;
  }

  /** Tháng đã có thì ném lỗi unique (23505); Service đổi thành ConflictError. */
  async insert(month: YearMonth, draft: SchedulePlan, actorId: string): Promise<WorkScheduleRow> {
    await this.sql`
      insert into work_schedule (month, draft, created_by, updated_by)
      values (${month}, ${this.sql.json(draft as never)}, ${actorId}::uuid, ${actorId}::uuid)`;
    return (await this.find(month))!;
  }

  /** Trả null khi version lệch (xung đột) hoặc chưa có tháng. */
  async saveDraft(
    month: YearMonth,
    draft: SchedulePlan,
    actorId: string,
    expectedVersion: number,
  ): Promise<WorkScheduleRow | null> {
    const rows = await this.sql`
      update work_schedule
        set draft = ${this.sql.json(draft as never)}, updated_by = ${actorId}::uuid, updated_at = now(),
            version = version + 1
      where month = ${month} and version = ${expectedVersion}
      returning month`;
    return rows.length ? this.find(month) : null;
  }

  /** Chép nháp sang bản công bố. Trả null khi version lệch hoặc chưa có tháng. */
  async publish(
    month: YearMonth,
    actorId: string,
    expectedVersion: number,
  ): Promise<WorkScheduleRow | null> {
    const rows = await this.sql`
      update work_schedule
        set published = draft, published_by = ${actorId}::uuid, published_at = now(),
            updated_by = ${actorId}::uuid, updated_at = now(), version = version + 1
      where month = ${month} and version = ${expectedVersion}
      returning month`;
    return rows.length ? this.find(month) : null;
  }
}
