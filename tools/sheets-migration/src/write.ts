import type { PasswordHasher } from '@ts24-htkh/core';
import type { Sql } from '@ts24-htkh/db';
import type { IsoDate } from '@ts24-htkh/shared';
import type { Model } from './model';
import { addKpiTotal, diffFigures, sheetFigures, type Figures } from './reconcile';
import { insertAll, teamIds } from './write-insert';

export const KNOWN_TABLES = ['app_user', 'user_session', 'audit_log', 'kpi_report', 'kpi_rate', 'report_note', 'work_schedule', 'holiday', 'ts24_session', 'ts24_template', 'ts24_ticket'] as const;

type Diff = { key: string; sheet: number; db: number }[];

/** Ném trong transaction để rollback khi đối chiếu lệch. */
export class ReconcileError extends Error {
  constructor(readonly diff: Diff) {
    super(`Đối chiếu lệch ${diff.length} mục: đã hoàn tác`);
  }
}

async function assertKnownTables(tx: Sql): Promise<void> {
  const rows = await tx<{ tablename: string }[]>`select tablename from pg_tables where schemaname = 'public'`;
  const known = new Set<string>([...KNOWN_TABLES, 'team']);
  const unknown = rows.map((r) => r.tablename).filter((t) => !known.has(t));
  if (unknown.length > 0) throw new Error(`Bảng chưa có quy tắc chép: ${unknown.join(', ')}`);
}

async function dbFigures(tx: Sql): Promise<Figures> {
  const [c] = await tx<Record<string, number>[]>`
    select (select count(*) from app_user)::int as "app_user",
      (select count(*) from app_user where status = 'locked')::int as "app_user:locked",
      (select count(*) from app_user where role = 'head')::int as "app_user:head",
      (select count(*) from app_user where role = 'manager')::int as "app_user:manager",
      (select count(*) from app_user where role = 'staff')::int as "app_user:staff",
      (select count(*) from kpi_report)::int as "kpi_report",
      (select count(*) from kpi_rate)::int as "kpi_rate",
      (select count(*) from holiday)::int as "holiday",
      (select count(*) from report_note n cross join lateral jsonb_object_keys(n.fields))::int as "report_note_fields",
      (select count(*) from ts24_ticket)::int as "ts24_ticket",
      (select count(*) from audit_log)::int as "audit_log"`;
  // Kỳ tính trong TS bằng cùng hàm với phía Sheet; view lo ngày VN và đơn giá.
  const rows = await tx<{ email: string; day: IsoDate; amount: number }[]>`
    select u.email, p.report_date::text as day, p.amount from kpi_report_priced p join app_user u on u.id = p.user_id`;
  const kpiTotals: Record<string, number> = {};
  for (const r of rows) addKpiTotal(kpiTotals, r.email, r.day, r.amount);
  return { counts: { ...c }, kpiTotals };
}

/** Xóa sạch dữ liệu (trừ team) rồi chép Model trong một transaction; lỗi hoặc lệch đối chiếu thì hoàn tác hết. */
export async function runMigration(sql: Sql, model: Model, hasher: PasswordHasher): Promise<{ ok: boolean; diff: Diff }> {
  if (model.rejects.length > 0) throw new Error(`Còn ${model.rejects.length} dòng bị từ chối: không ghi DB`);
  const hashes = new Map<string, string | null>();
  for (const u of model.users) hashes.set(u.email, u.password ? await hasher.hash(u.password) : null);
  try {
    await sql.begin(async (trx) => {
      const tx = trx as unknown as Sql;
      await assertKnownTables(tx);
      // Tên bảng là hằng trong code, không phải input.
      await tx.unsafe(`truncate table ${KNOWN_TABLES.map((t) => `public.${t}`).join(', ')} restart identity cascade`);
      const teams = await teamIds(tx, model);
      await insertAll(tx, model, hashes, teams);
      const diff = diffFigures(sheetFigures(model), await dbFigures(tx));
      if (diff.length > 0) throw new ReconcileError(diff);
    });
  } catch (e) {
    if (e instanceof ReconcileError) return { ok: false, diff: e.diff };
    throw e;
  }
  return { ok: true, diff: [] };
}
