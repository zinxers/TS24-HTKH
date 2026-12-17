import { createSql } from '@ts24-htkh/db';
import { DEFAULT_KPI_RATES, KENH, type IsoDate } from '@ts24-htkh/shared';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { KpiIn, Model } from './model';
import { sheetFigures } from './reconcile';
import { runMigration } from './write';

// skew.on: phía Sheet đếm thêm 1 app_user để giả lập đối chiếu lệch.
const skew = vi.hoisted(() => ({ on: false }));
vi.mock('./reconcile', async (importOriginal) => {
  const real = await importOriginal<typeof import('./reconcile')>();
  return {
    ...real,
    sheetFigures: (m: Model) => {
      const f = real.sheetFigures(m);
      if (skew.on) f.counts.app_user! += 1;
      return f;
    },
  };
});

// Cần `pnpm supabase start`. Test này xóa sạch dữ liệu giả của DB local: chạy `pnpm supabase db reset` trước bộ test db.
const sql = createSql('postgresql://postgres:postgres@127.0.0.1:54322/postgres');
const hasher = { hash: async (p: string) => 'h:' + p, verify: async () => false };
const TEAM = 'Thuế, Kế toán và Hệ thống quản lý';

afterAll(async () => { await sql.end(); });

const kpi = (rowId: string, createdAt: string, noiDung = 'x'): KpiIn => ({
  row: 2, rowId, email: 'b@example.com', fullName: 'B', teamName: TEAM, ticket: 'TICKET/1',
  kenh: 'Chăm sóc KH', phanLoai: 'Hỗ trợ sử dụng', noiDung, createdAt,
});

function fixture(): Model {
  return {
    users: [
      { email: 'a@example.com', fullName: 'A', role: 'head', teamName: null, status: 'active', password: 'pw', failedLoginCount: 0 },
      { email: 'b@example.com', fullName: 'B', role: 'staff', teamName: TEAM, status: 'locked', password: null, failedLoginCount: 2 },
    ],
    // 15/12/2026 23:59:59 và 16/12/2026 0:00:01 giờ VN: hai kỳ tháng khác nhau.
    kpi: [kpi('abcdefgh-1', '2026-12-15T16:59:59.000Z'), kpi('abcdefgh-2', '2026-12-15T17:00:01.000Z'), kpi('abcdefgh-3', '2026-12-01T03:00:00.000Z')],
    rates: KENH.map((kenh) => ({ row: 0, effectiveFrom: '2000-01-01' as IsoDate, kenh, amount: DEFAULT_KPI_RATES[kenh], byEmail: null })),
    holidays: [{ row: 2, day: '2026-01-01' as IsoDate, name: 'Tết Dương lịch', byEmail: 'a@example.com', createdAt: '2025-12-01T03:00:00.000Z' }],
    notes: [{ reportType: 'WR', periodStart: '2026-12-05' as IsoDate, teamName: TEAM, fields: { vanDe: 'x', deXuat: 'y' }, byEmail: 'a@example.com', byName: 'A', byRow: 2, updatedAt: '2026-12-10T03:00:00.000Z', sheetFieldCount: 2 }],
    tickets: [{ row: 2, email: 'b@example.com', odooId: 101, name: 'Công ty X', mst: '0100000000', kenh: 'C', title: 't', noiDung: 'n', kind: 'image', status: 'closed', createdAt: '2026-12-10T03:00:00.000Z', closedAt: '2026-12-11T03:00:00.000Z' }],
    audit: [
      { row: 2, actorEmail: 'a@example.com', action: 'account.lock', targetEmail: 'b@example.com', detail: { chiTiet: 'x' }, createdAt: '2026-12-10T03:00:00.000Z' },
      { row: 2, actorEmail: 'a@example.com', action: 'account.create', targetEmail: null, detail: {}, createdAt: '2026-12-09T03:00:00.000Z' },
    ],
    rejects: [], sheetRows: {},
  };
}

async function counts() {
  const tables = ['app_user', 'user_session', 'kpi_report', 'kpi_rate', 'holiday', 'report_note', 'ts24_ticket', 'audit_log'] as const;
  const out: Record<string, number> = {};
  for (const t of tables) out[t] = (await sql<{ n: number }[]>`select count(*)::int as n from ${sql(t)}`)[0]!.n;
  return out;
}

const EXPECTED = { app_user: 2, user_session: 0, kpi_report: 3, kpi_rate: 11, holiday: 1, report_note: 1, ts24_ticket: 1, audit_log: 2 };

describe('runMigration', () => {
  it('ghi đủ, đối chiếu lệch 0 (kể cả mốc nửa đêm 15/16)', async () => {
    const m = fixture();
    expect(sheetFigures(m).kpiTotals).toMatchObject({ 'b@example.com|M|2026-11-16': 10000, 'b@example.com|M|2026-12-16': 5000 });
    expect(await runMigration(sql, m, hasher)).toEqual({ ok: true, diff: [] });
    expect(await counts()).toEqual(EXPECTED);
    const [a] = await sql<{ password_hash: string | null }[]>`select password_hash from app_user where role = 'head'`;
    expect(a!.password_hash).toBe('h:pw');
  });

  it('chạy lần hai cùng Model: đạt, số dòng không đổi', async () => {
    expect(await runMigration(sql, fixture(), hasher)).toEqual({ ok: true, diff: [] });
    expect(await runMigration(sql, fixture(), hasher)).toEqual({ ok: true, diff: [] });
    expect(await counts()).toEqual(EXPECTED);
  });

  it('lỗi giữa chừng: rollback, dữ liệu cũ còn, trigger kpi_rate_guard vẫn bật', async () => {
    await runMigration(sql, fixture(), hasher);
    const bad = fixture();
    bad.kpi.push(kpi('abcdefgh-9', '2026-12-02T03:00:00.000Z', 'x'.repeat(1001)));
    await expect(runMigration(sql, bad, hasher)).rejects.toThrow();
    expect(await counts()).toEqual(EXPECTED);
    const [t] = await sql<{ tgenabled: string }[]>`select tgenabled from pg_trigger where tgname = 'kpi_rate_guard'`;
    expect(t!.tgenabled).toBe('O');
  });

  it('đối chiếu lệch: trả ok false kèm diff, hoàn tác, trigger vẫn bật', async () => {
    await runMigration(sql, fixture(), hasher);
    skew.on = true;
    try {
      const res = await runMigration(sql, fixture(), hasher);
      expect(res.ok).toBe(false);
      expect(res.diff).toContainEqual({ key: 'app_user', sheet: 3, db: 2 });
    } finally {
      skew.on = false;
    }
    expect(await counts()).toEqual(EXPECTED);
    const [t] = await sql<{ tgenabled: string }[]>`select tgenabled from pg_trigger where tgname = 'kpi_rate_guard'`;
    expect(t!.tgenabled).toBe('O');
  });

  it('tên team không có trong bảng team: ném lỗi nêu tên team, không ghi', async () => {
    await runMigration(sql, fixture(), hasher);
    const bad = fixture();
    bad.kpi[0]!.teamName = 'Team Lạ';
    await expect(runMigration(sql, bad, hasher)).rejects.toThrow('Team Lạ');
    expect(await counts()).toEqual(EXPECTED);
  });

  it('lỗi ngay khi kpi_rate_guard đang tắt (đơn giá sai): rollback, trigger bật lại', async () => {
    await runMigration(sql, fixture(), hasher);
    const bad = fixture();
    bad.rates[0]!.amount = 2_000_000;
    await expect(runMigration(sql, bad, hasher)).rejects.toThrow();
    expect(await counts()).toEqual(EXPECTED);
    const [t] = await sql<{ tgenabled: string }[]>`select tgenabled from pg_trigger where tgname = 'kpi_rate_guard'`;
    expect(t!.tgenabled).toBe('O');
  });

  it('có bảng public lạ: ném lỗi nêu tên bảng, không ghi gì', async () => {
    await runMigration(sql, fixture(), hasher);
    await sql.unsafe('create table public.zz_bang_la_test (id int)');
    try {
      await expect(runMigration(sql, fixture(), hasher)).rejects.toThrow('zz_bang_la_test');
      expect(await counts()).toEqual(EXPECTED);
    } finally {
      await sql.unsafe('drop table public.zz_bang_la_test');
    }
  });

  it('Model còn dòng bị từ chối: ném lỗi, DB không đổi', async () => {
    await runMigration(sql, fixture(), hasher);
    const bad = fixture();
    bad.users.pop();
    bad.rejects.push({ tab: 'USER', row: 3, reason: 'Email trùng' });
    await expect(runMigration(sql, bad, hasher)).rejects.toThrow();
    expect(await counts()).toEqual(EXPECTED);
  });

  it('sau khi chạy, trigger vẫn chặn đơn giá ngày đã qua với role chủ', async () => {
    await runMigration(sql, fixture(), hasher);
    await expect(sql`insert into kpi_rate (effective_from, kenh, amount) values ('2001-01-01', 'Chăm sóc KH', 1)`)
      .rejects.toThrow('kpi_rate: không được đặt đơn giá cho ngày đã qua');
  });
});
