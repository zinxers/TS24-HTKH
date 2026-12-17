const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
// So khớp đúng tên host direct staging, không so chuỗi con: host giả có thể chứa mã dự án.
const STAGING_HOST = 'db.uakaccibucgboyhbzyzt.supabase.co';

/** Chỉ cho chạy vào DB local hoặc staging, không qua transaction pooler. Trả `host:port` để in (không lộ mật khẩu). */
export function assertAllowedHost(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    // Lỗi gốc của Node giữ nguyên URL (có mật khẩu) trong `.input`: không ném lại nó.
    throw new Error('MIGRATION_DATABASE_URL không phải URL hợp lệ');
  }
  if (!LOCAL_HOSTS.has(u.hostname) && u.hostname !== STAGING_HOST) {
    throw new Error('MIGRATION_DATABASE_URL không trỏ local hoặc staging: từ chối chạy');
  }
  const port = u.port || '5432';
  if (port === '6543') throw new Error('Không chạy qua transaction pooler (6543): dùng cổng session hoặc direct');
  return `${u.hostname}:${port}`;
}
