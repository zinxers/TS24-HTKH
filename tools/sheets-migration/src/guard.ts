const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
// So khớp đúng tên host direct staging, không so chuỗi con: host giả có thể chứa mã dự án.
const STAGING_HOST = 'db.uakaccibucgboyhbzyzt.supabase.co';
// Session pooler (IPv4) dùng chung cho nhiều project: chỉ nhận khi user đúng `postgres.<ref staging>`.
const STAGING_POOLER_HOST = 'aws-1-ap-southeast-1.pooler.supabase.com';
const STAGING_POOLER_USER = 'postgres.uakaccibucgboyhbzyzt';

/** Chỉ cho chạy vào DB local hoặc staging, không qua transaction pooler. Trả `host:port` để in (không lộ mật khẩu). */
export function assertAllowedHost(url: string): string {
  // postgres.js tách URL khác WHATWG: lấy host/port từ query và không dừng ở `#`. Có thì từ chối, không kiểm tiếp.
  if (/[?#]/.test(url)) throw new Error('MIGRATION_DATABASE_URL không được có tham số (?) hay #: từ chối chạy');
  let u: URL;
  let user: string;
  try {
    u = new URL(url);
    user = decodeURIComponent(u.username);
  } catch {
    // Lỗi gốc của Node giữ nguyên URL (có mật khẩu) trong `.input`: không ném lại nó.
    throw new Error('MIGRATION_DATABASE_URL không phải URL hợp lệ');
  }
  const isPooler = u.hostname === STAGING_POOLER_HOST && user === STAGING_POOLER_USER;
  if (!LOCAL_HOSTS.has(u.hostname) && u.hostname !== STAGING_HOST && !isPooler) {
    throw new Error('MIGRATION_DATABASE_URL không trỏ local hoặc staging: từ chối chạy');
  }
  const port = u.port || '5432';
  if (port === '6543') throw new Error('Không chạy qua transaction pooler (6543): dùng cổng session hoặc direct');
  return `${u.hostname}:${port}`;
}
