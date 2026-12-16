const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const STAGING_REF = 'uakaccibucgboyhbzyzt';

/** Chỉ cho chạy vào DB local hoặc staging, không qua transaction pooler. Trả `host:port` để in (không lộ mật khẩu). */
export function assertAllowedHost(url: string): string {
  const u = new URL(url);
  if (!LOCAL_HOSTS.has(u.hostname) && !u.hostname.includes(STAGING_REF)) {
    throw new Error('MIGRATION_DATABASE_URL không trỏ local hoặc staging: từ chối chạy');
  }
  const port = u.port || '5432';
  if (port === '6543') throw new Error('Không chạy qua transaction pooler (6543): dùng cổng session hoặc direct');
  return `${u.hostname}:${port}`;
}
