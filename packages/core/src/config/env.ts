export interface Env {
  databaseUrl: string;
  sessionSecret: string;
}

// Gọi lúc cần (container tạo lười), không đọc env lúc import để build/test không cần secret.
export function getEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const databaseUrl = source.DATABASE_URL;
  if (!databaseUrl) throw new Error('Thiếu biến môi trường DATABASE_URL');
  const sessionSecret = source.SESSION_SECRET;
  if (!sessionSecret) throw new Error('Thiếu biến môi trường SESSION_SECRET');
  if (Buffer.byteLength(sessionSecret, 'utf8') < 32) throw new Error('SESSION_SECRET phải dài ít nhất 32 byte');
  return { databaseUrl, sessionSecret };
}

/** Đọc riêng ở lần đầu dùng Storage, không nằm trong getEnv(): thiếu biến chỉ làm hỏng route ảnh đại diện. */
export function getStorageEnv(source: NodeJS.ProcessEnv = process.env): { url: string; serviceRoleKey: string } {
  const url = source.SUPABASE_URL;
  if (!url) throw new Error('Thiếu biến môi trường SUPABASE_URL');
  if (!URL.canParse(url)) throw new Error('SUPABASE_URL không phải URL');
  const serviceRoleKey = source.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) throw new Error('Thiếu biến môi trường SUPABASE_SERVICE_ROLE_KEY');
  return { url, serviceRoleKey };
}
