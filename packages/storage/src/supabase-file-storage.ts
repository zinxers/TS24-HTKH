import { StorageError, type FileStorage } from './file-storage';

export interface SupabaseStorageConfig {
  url: string;
  serviceRoleKey: string;
  bucket: string;
}

interface Reply {
  ok: boolean;
  status: number;
  bytes: Uint8Array;
}

/** Gọi REST của Supabase Storage. Không dùng URL công khai hay signed URL. */
export class SupabaseFileStorage implements FileStorage {
  private cached: SupabaseStorageConfig | undefined;

  /** `config` gọi ở lần dùng đầu tiên: thiếu biến môi trường không làm hỏng lúc khởi động. */
  constructor(
    private readonly config: () => SupabaseStorageConfig,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly timeoutMs = 10_000,
  ) {}

  async put(path: string, bytes: Uint8Array, contentType: string): Promise<void> {
    const reply = await this.request('POST', `object/${this.bucket()}/${encodePath(path)}`, bytes as BodyInit, {
      'content-type': contentType,
      'x-upsert': 'false',
    });
    if (!reply.ok) throw failed('ghi', reply);
  }

  async get(path: string): Promise<Uint8Array | null> {
    const reply = await this.request('GET', `object/authenticated/${this.bucket()}/${encodePath(path)}`);
    if (reply.ok) return reply.bytes;
    if (isNotFound(reply)) return null;
    throw failed('đọc', reply);
  }

  async remove(path: string): Promise<void> {
    // Xóa theo danh sách: file không có thì Storage trả [] chứ không báo lỗi.
    const body = JSON.stringify({ prefixes: [path] });
    const reply = await this.request('DELETE', `object/${this.bucket()}`, body, { 'content-type': 'application/json' });
    if (!reply.ok) throw failed('xóa', reply);
  }

  private settings(): SupabaseStorageConfig {
    return (this.cached ??= this.config());
  }

  private bucket(): string {
    return encodeURIComponent(this.settings().bucket);
  }

  private async request(
    method: string,
    path: string,
    body?: BodyInit,
    headers: Record<string, string> = {},
  ): Promise<Reply> {
    const { url, serviceRoleKey } = this.settings();
    try {
      const res = await this.fetchFn(`${url.replace(/\/+$/, '')}/storage/v1/${path}`, {
        method,
        headers: { apikey: serviceRoleKey, authorization: `Bearer ${serviceRoleKey}`, ...headers },
        body,
        redirect: 'error', // không mang khóa sang máy khác
        signal: AbortSignal.timeout(this.timeoutMs), // tính cả lúc đọc body
      });
      return { ok: res.ok, status: res.status, bytes: new Uint8Array(await res.arrayBuffer()) };
    } catch {
      // Lỗi gốc của fetch có thể chứa URL nội bộ: không chép theo.
      throw new StorageError('Kho file không phản hồi');
    }
  }
}

const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

const failed = (action: string, { status }: Reply) => new StorageError(`Kho file báo lỗi ${status} khi ${action} file`);

/** Storage có thể trả HTTP 400 kèm `statusCode: "404"` trong JSON. */
function isNotFound({ status, bytes }: Reply): boolean {
  if (status === 404) return true;
  if (status !== 400) return false;
  try {
    return String((JSON.parse(new TextDecoder().decode(bytes)) as { statusCode?: unknown }).statusCode) === '404';
  } catch {
    return false;
  }
}
