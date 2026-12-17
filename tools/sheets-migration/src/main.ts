import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Argon2PasswordHasher } from '@ts24-htkh/core';
import { createSql } from '@ts24-htkh/db';
import { toVnDate, type IsoDate } from '@ts24-htkh/shared';
import { readSheets } from '@ts24-htkh/xlsx-report';
import { buildModel } from './build';
import { assertAllowedHost } from './guard';
import type { Model } from './model';
import { sheetFigures } from './reconcile';
import { runMigration } from './write';

type Diff = { key: string; sheet: number; db: number }[];

export interface Io {
  readFile(path: string): Uint8Array;
  env(name: string): string | undefined;
  print(line: string): void;
  today(): IsoDate;
  migrate(url: string, model: Model): Promise<{ ok: boolean; diff: Diff }>;
}

const USAGE = 'Cách dùng: pnpm --filter @ts24-htkh/sheets-migration start <file.xlsx> [--dry-run]';

/** Thay email trong khóa kpiTotals (`email|M|ngày`) bằng số thứ tự người `#n`: báo cáo không in email. */
function anonymize(diff: Diff): Diff {
  const ids = new Map<string, number>();
  return diff.map((d) => {
    const [who, ...rest] = d.key.split('|');
    if (rest.length === 0 || !who!.includes('@')) return d;
    if (!ids.has(who!)) ids.set(who!, ids.size + 1);
    return { ...d, key: [`#${ids.get(who!)}`, ...rest].join('|') };
  });
}

// Lỗi Postgres: message/detail/where có thể chứa giá trị ô (email, họ tên) nên chỉ in mã SQLSTATE.
function fail(io: Io, e: unknown): number {
  const pg = e as { code?: unknown; severity?: unknown } | null;
  const isPg = e instanceof Error && typeof pg?.code === 'string' && typeof pg.severity === 'string';
  io.print(isPg ? `Lỗi cơ sở dữ liệu (mã ${pg.code as string}): không in chi tiết để không lộ dữ liệu.` : `Lỗi: ${e instanceof Error ? e.message : 'không rõ nguyên nhân'}`);
  return 1;
}

export async function run(args: string[], io: Io): Promise<number> {
  const file = args.find((a) => !a.startsWith('--'));
  const dry = args.includes('--dry-run');
  if (!file || args.some((a) => a.startsWith('--') && a !== '--dry-run')) {
    io.print(USAGE);
    return 1;
  }

  let model: Model;
  try {
    const sheets = readSheets(io.readFile(file));
    model = buildModel(sheets, io.today());
  } catch (e) {
    return fail(io, e);
  }

  for (const [tab, n] of Object.entries(model.sheetRows)) io.print(`Đọc ${tab}: ${n} dòng`);
  for (const [k, v] of Object.entries(sheetFigures(model).counts)) io.print(`Sẽ ghi ${k}: ${v}`);
  for (const r of model.rejects) io.print(`${r.tab} dòng ${r.row}: ${r.reason}`);
  if (model.rejects.length > 0) {
    io.print('Có dòng bị từ chối: không ghi gì.');
    return 1;
  }
  if (dry) {
    io.print('Chạy thử: không ghi gì.');
    return 0;
  }

  const url = io.env('MIGRATION_DATABASE_URL');
  if (!url) {
    io.print('Thiếu MIGRATION_DATABASE_URL: đặt trong .env.local (role chủ postgres, cổng session/direct, không qua pooler 6543).');
    return 1;
  }
  try {
    io.print(`Cơ sở dữ liệu: ${assertAllowedHost(url)}`);
    const res = await io.migrate(url, model);
    if (res.ok) {
      io.print('Đối chiếu lệch 0: đã chép xong.');
      return 0;
    }
    io.print('mục | Sheet | DB');
    for (const d of anonymize(res.diff)) io.print(`${d.key} | ${d.sheet} | ${d.db}`);
    io.print('Đối chiếu lệch: đã hoàn tác, DB giữ nguyên.');
    return 1;
  } catch (e) {
    return fail(io, e);
  }
}

const nodeIo: Io = {
  readFile: (p) => readFileSync(p),
  env: (n) => process.env[n],
  print: (l) => console.log(l),
  today: () => toVnDate(new Date()),
  async migrate(url, model) {
    const sql = createSql(url);
    try {
      return await runMigration(sql, model, new Argon2PasswordHasher());
    } finally {
      await sql.end();
    }
  },
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await run(process.argv.slice(2), nodeIo);
}
