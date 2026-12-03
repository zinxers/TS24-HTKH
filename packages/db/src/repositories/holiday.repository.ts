import type { Holiday, IsoDate } from '@ts24-htkh/shared';
import type { Sql } from '../client';

/** Chỉ đọc/ghi holiday. Luật quyền, kiểm trùng và nhật ký nằm ở Service. */
export class HolidayRepository {
  constructor(private readonly sql: Sql) {}

  /** Các ngày lễ còn hiệu lực từ `from` đến `to`, sắp theo ngày. */
  async between(from: IsoDate, to: IsoDate): Promise<Holiday[]> {
    return this.sql<Holiday[]>`
      select to_char(day, 'YYYY-MM-DD') as day, name from holiday
      where deleted_at is null and day between ${from}::date and ${to}::date
      order by day`;
  }

  /** Trùng ngày còn hiệu lực thì lỗi 23505 (ux_holiday_day). */
  async insertMany(days: IsoDate[], name: string, actorId: string): Promise<void> {
    if (!days.length) return;
    await this.sql`
      insert into holiday (day, name, created_by)
      select d, ${name}, ${actorId} from unnest(${days}::date[]) as d`;
  }

  /** Xóa mềm; trả số dòng đã xóa. */
  async softDeleteDays(days: IsoDate[], actorId: string): Promise<number> {
    if (!days.length) return 0;
    const r = await this.sql`
      update holiday set deleted_at = now(), deleted_by = ${actorId}
      where deleted_at is null and day = any(${days}::date[])`;
    return r.count;
  }
}
