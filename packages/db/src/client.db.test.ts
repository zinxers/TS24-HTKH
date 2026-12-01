import net from 'node:net';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createSql, type Sql } from './client';

const URL_DB = new URL(process.env.DATABASE_URL ?? 'postgresql://ts24_app:ts24_app_dev@127.0.0.1:54322/postgres');

let server: net.Server;
let sql: Sql;
let maxPending: number;

/** Đếm message kết thúc lượt (`ends`) trong luồng giao thức PostgreSQL: 1 byte loại + 4 byte độ dài. */
function counter(ends: string, onEnd: () => void, skipStartup = false) {
  let buf = Buffer.alloc(0);
  let startup = skipStartup;
  return (chunk: Buffer) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      const head = startup ? 0 : 1;
      if (buf.length < head + 4) return;
      const size = head + buf.readUInt32BE(head);
      if (buf.length < size) return;
      if (!startup && ends.includes(String.fromCharCode(buf[0]!))) onEnd();
      startup = false;
      buf = buf.subarray(size);
    }
  };
}

beforeEach(async () => {
  maxPending = 0;
  server = net.createServer((client) => {
    const db = net.connect(Number(URL_DB.port), URL_DB.hostname);
    // Lượt bắt đầu kết nối cũng kết thúc bằng ReadyForQuery.
    let pending = 1;
    client.on('data', counter('QS', () => (maxPending = Math.max(maxPending, ++pending)), true));
    db.on('data', counter('Z', () => pending--));
    client.on('error', () => db.destroy());
    db.on('error', () => client.destroy());
    client.pipe(db).pipe(client);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const url = new URL(URL_DB);
  url.hostname = '127.0.0.1';
  url.port = String((server.address() as net.AddressInfo).port);
  sql = createSql(url.href);
});

afterEach(async () => {
  await sql.end();
  await new Promise((done) => server.close(done));
});

// Supavisor trước 2.10 (cổng 6543) làm mất câu trả lời của truy vấn gửi dồn: request treo tới hết hạn.
it('nhiều truy vấn song song hơn số kết nối: mỗi kết nối chỉ một truy vấn chờ trả lời', async () => {
  for (let round = 0; round < 3; round++) {
    const rows = await Promise.all(
      Array.from({ length: 40 }, (_, i) => (i % 2 ? sql`select ${i}::int as n` : sql`select 1 as n, pg_sleep(0.005)`)),
    );
    expect(rows).toHaveLength(40);
  }
  expect(maxPending).toBe(1);
});

it('transaction và truy vấn song song vẫn chạy', async () => {
  const jobs = Array.from({ length: 24 }, (_, i) =>
    i % 2 ? sql`select ${i}::int as n` : sql.begin((tx) => tx`select ${i}::int as n`),
  );
  const rows = await Promise.all(jobs);
  expect(rows.map((r) => r[0]!.n)).toEqual(Array.from({ length: 24 }, (_, i) => i));
});
