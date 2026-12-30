import { type ApprovedEvaluation, type Role, SCORE_KEYS, type Scores, type YearMonth } from '@ts24-htkh/shared';
import type { Sql } from '../client';

export interface EvaluationSubmission {
  by: string;
  byName: string;
  at: string;
}

export interface EvaluationMonthRow {
  month: YearMonth;
  /** Theo teamId. */
  submissions: Record<string, EvaluationSubmission>;
  approved: ApprovedEvaluation | null;
  approvedAt: string | null;
  approvedByName: string | null;
  version: number;
}

/** Kèm họ tên, Mã NV, vai trò hiện tại từ app_user, kể cả tài khoản đã khóa hay đã xóa. */
export interface EvaluationScoreRow {
  userId: string;
  /** null = dòng Trưởng phòng. */
  teamId: string | null;
  employeeCode: string | null;
  fullName: string;
  role: Role;
  scores: Scores;
  surplus: boolean;
  excluded: boolean;
  work: string;
  version: number;
}

export type EvaluationScoreInput = Pick<
  EvaluationScoreRow,
  'userId' | 'teamId' | 'scores' | 'surplus' | 'excluded' | 'work'
>;

/**
 * Chỉ đọc/ghi staff_evaluation và evaluation_month. Luật quyền và chia người nằm ở Service.
 * Không hàm ghi nào tự tăng version tháng: Service gọi `bumpMonth` một lần mỗi transaction.
 */
export class EvaluationRepository {
  constructor(private readonly sql: Sql) {}

  async findMonth(month: YearMonth): Promise<EvaluationMonthRow | null> {
    const [row] = await this.sql<EvaluationMonthRow[]>`
      select m.month, m.submissions, m.approved, m.approved_at as "approvedAt", u.full_name as "approvedByName",
        m.version
      from evaluation_month m left join app_user u on u.id = m.approved_by
      where m.month = ${month}`;
    return row ?? null;
  }

  /** Tạo dòng tháng nếu chưa có rồi khóa tới hết transaction. */
  async lockMonth(month: YearMonth): Promise<EvaluationMonthRow> {
    await this.sql`insert into evaluation_month (month) values (${month}) on conflict (month) do nothing`;
    await this.sql`select month from evaluation_month where month = ${month} for update`;
    return (await this.findMonth(month))!;
  }

  async listRows(month: YearMonth): Promise<EvaluationScoreRow[]> {
    const rows = await this.sql<(Omit<EvaluationScoreRow, 'scores'> & Scores)[]>`
      select e.user_id as "userId", e.team_id as "teamId", u.employee_code as "employeeCode",
        u.full_name as "fullName", u.role, e.surplus, e.excluded, e.work, e.version,
        e.csat::float8, e.qa::float8, e.sla::float8, e.solved::float8, e.reopen::float8, e.tagging::float8,
        e.notes::float8, e.discipline::float8
      from staff_evaluation e join app_user u on u.id = e.user_id
      where e.month = ${month}`;
    return rows.map(({ csat, qa, sla, solved, reopen, tagging, notes, discipline, ...row }) => ({
      ...row,
      scores: { csat, qa, sla, solved, reopen, tagging, notes, discipline },
    }));
  }

  /** `expected` null = thêm mới. Trả false khi version lệch hoặc dòng đã có. */
  async saveRow(
    month: YearMonth,
    row: EvaluationScoreInput,
    expected: number | null,
    actorId: string,
  ): Promise<boolean> {
    const values = {
      team_id: row.teamId,
      ...row.scores,
      surplus: row.surplus,
      excluded: row.excluded,
      work: row.work,
      updated_by: actorId,
    };
    const columns = ['team_id', ...SCORE_KEYS, 'surplus', 'excluded', 'work', 'updated_by'] as const;
    const rows =
      expected === null
        ? await this.sql`
            insert into staff_evaluation ${this.sql({ month, user_id: row.userId, ...values }, 'month', 'user_id', ...columns)}
            on conflict (month, user_id) do nothing returning id`
        : await this.sql`
            update staff_evaluation set ${this.sql(values, ...columns)}, version = version + 1
            where month = ${month} and user_id = ${row.userId} and version = ${expected} returning id`;
    return rows.length > 0;
  }

  /**
   * Phần công việc khác rỗng gần nhất trước `month` của từng người, chỉ tính dòng ở team hiện tại của họ.
   * Tháng đã duyệt lấy chữ của bản đã duyệt, không lấy chữ đang sửa lại.
   */
  async latestWork(month: YearMonth, userIds: string[]): Promise<Map<string, string>> {
    if (!userIds.length) return new Map();
    const rows = await this.sql<{ userId: string; work: string }[]>`
      select distinct on (e.user_id) e.user_id as "userId", w.work
      from staff_evaluation e
      join app_user u on u.id = e.user_id and u.team_id is not distinct from e.team_id
      left join evaluation_month m on m.month = e.month
      cross join lateral (
        select case when m.approved is null then e.work else (
          select p->>'work'
          from jsonb_array_elements(
            jsonb_build_array(m.approved->'head') || jsonb_path_query_array(m.approved, '$.teams[*].rows[*]')
          ) p
          where p->>'userId' = e.user_id::text
        ) end as work
      ) w
      where e.user_id in ${this.sql(userIds)} and e.month < ${month} and w.work <> ''
      order by e.user_id, e.month desc`;
    return new Map(rows.map((r) => [r.userId, r.work]));
  }

  async setSubmission(month: YearMonth, teamId: string, s: EvaluationSubmission): Promise<void> {
    await this.sql`
      update evaluation_month set submissions = submissions || ${this.sql.json({ [teamId]: s } as never)}
      where month = ${month}`;
  }

  async setApproved(month: YearMonth, approved: ApprovedEvaluation, actorId: string): Promise<void> {
    await this.sql`
      update evaluation_month
      set approved = ${this.sql.json(approved as never)}, approved_by = ${actorId}, approved_at = now()
      where month = ${month}`;
  }

  async bumpMonth(month: YearMonth): Promise<void> {
    await this.sql`update evaluation_month set version = version + 1 where month = ${month}`;
  }
}
