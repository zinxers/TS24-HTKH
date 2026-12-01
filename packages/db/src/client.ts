import postgres from 'postgres';

export type Sql = postgres.Sql;

// timestamptz (oid 1184) trả về chuỗi ISO 8601 thay vì Date, khớp types.generated.ts.
const isoTimestamp = {
  to: 1184,
  from: [1184],
  serialize: (x: unknown) => (x instanceof Date ? x.toISOString() : String(x)),
  parse: (x: string) => new Date(x).toISOString(),
};

// prepare: false để chạy được qua pooler (Supavisor transaction mode).
// max_pipeline: 1 vì Supavisor trước 2.10 làm mất câu trả lời của truy vấn gửi dồn: request treo tới hết hạn.
export function createSql(url: string): Sql {
  return postgres(url, { prepare: false, max_pipeline: 1, types: { isoTimestamp } }) as unknown as Sql;
}
