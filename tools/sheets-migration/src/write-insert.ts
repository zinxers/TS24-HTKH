import type { Sql } from '@ts24-htkh/db';
import type { Model } from './model';

const BATCH = 1000;

async function insertBatches(tx: Sql, table: string, rows: Record<string, unknown>[]): Promise<void> {
  for (let i = 0; i < rows.length; i += BATCH) await tx`insert into ${tx(table)} ${tx(rows.slice(i, i + BATCH))}`;
}

/** Tên team trong Model → id. Team không bị xóa khi chép: tên lạ thì dừng, nêu tên (tên team không phải dữ liệu cá nhân). */
export async function teamIds(tx: Sql, model: Model): Promise<Map<string, string>> {
  const rows = await tx<{ id: string; name: string }[]>`select id, name from team`;
  const teams = new Map(rows.map((r) => [r.name, r.id]));
  const names = [...model.users, ...model.kpi, ...model.notes].map((x) => x.teamName).filter((n): n is string => !!n);
  const unknown = [...new Set(names)].filter((n) => !teams.has(n));
  if (unknown.length > 0) throw new Error(`Team không có trong bảng team: ${unknown.join(', ')}`);
  return teams;
}

/** Chèn toàn bộ Model; giữ nguyên created_at/updated_at từ Sheet. Chạy trong transaction của runMigration. */
export async function insertAll(tx: Sql, model: Model, hashes: Map<string, string | null>, teams: Map<string, string>): Promise<void> {
  const team = (name: string | null) => (name ? teams.get(name)! : null);
  // Giữ chỗ không có team (role staff bắt buộc team): team sort_order nhỏ nhất (spec).
  const [fallback] = await tx<{ id: string }[]>`select id from team order by sort_order limit 1`;
  const users = await tx<{ id: string; email: string }[]>`
    insert into app_user ${tx(model.users.map((u) => ({
      email: u.email, full_name: u.fullName, role: u.role, team_id: u.placeholder && !u.teamName ? fallback?.id ?? null : team(u.teamName), status: u.status,
      password_hash: hashes.get(u.email) ?? null, failed_login_count: u.failedLoginCount,
    })))} returning id, email`;
  const ids = new Map(users.map((u) => [u.email, u.id]));
  const id = (email: string) => {
    const found = ids.get(email);
    if (!found) throw new Error('Có dòng tham chiếu email không có tài khoản trong Model');
    return found;
  };
  const nameOf = new Map(model.users.map((u) => [u.email, u.fullName]));

  // Chỉ tắt kpi_rate_guard (chặn ngày đã qua) trong transaction; rollback cũng trả trigger về bật.
  await tx`alter table public.kpi_rate disable trigger kpi_rate_guard`;
  await insertBatches(tx, 'kpi_rate', model.rates.map((r) => ({
    effective_from: r.effectiveFrom, kenh: r.kenh, amount: r.amount, created_by: r.byEmail ? id(r.byEmail) : null,
  })));
  await tx`alter table public.kpi_rate enable trigger kpi_rate_guard`;

  await insertBatches(tx, 'holiday', model.holidays.map((h) => ({
    day: h.day, name: h.name, created_by: id(h.byEmail), created_at: h.createdAt, updated_at: h.createdAt,
  })));
  await insertBatches(tx, 'report_note', model.notes.map((n) => ({
    report_type: n.reportType, period_start: n.periodStart, team_id: team(n.teamName), fields: tx.json(n.fields),
    updated_by: id(n.byEmail), updated_by_name: n.byName || nameOf.get(n.byEmail)!, updated_at: n.updatedAt,
  })));
  await insertBatches(tx, 'kpi_report', model.kpi.map((k) => ({
    row_id: k.rowId, user_id: id(k.email), full_name: k.fullName, team_id: team(k.teamName), ticket: k.ticket,
    kenh: k.kenh, phan_loai: k.phanLoai, noi_dung: k.noiDung, created_at: k.createdAt, updated_at: k.createdAt,
  })));
  await insertBatches(tx, 'ts24_ticket', model.tickets.map((t) => ({
    user_id: id(t.email), odoo_id: t.odooId, name: t.name, mst: t.mst, kenh: t.kenh, title: t.title, noi_dung: t.noiDung,
    kind: t.kind, status: t.status, created_at: t.createdAt, closed_at: t.closedAt,
  })));
  await insertBatches(tx, 'audit_log', model.audit.map((a) => ({
    actor_id: id(a.actorEmail), action: a.action, target_id: a.targetEmail ? id(a.targetEmail) : null,
    detail: tx.json(a.detail as never), created_at: a.createdAt, updated_at: a.createdAt,
  })));
}
