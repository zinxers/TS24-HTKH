import { StorageError, type FileStorage } from './file-storage';

export interface SupabaseStorageConfig {
  url: string;
  serviceRoleKey: string;
  bucket: string;
}

/** Xóa chỉ là dọn dẹp, người dùng đang chờ kết quả: không chờ lâu. */
const REMOVE_TIMEOUT_MS = 3_000;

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
    const body = errorBody(reply);
    if (body.code === 'NoSuchBucket' || body.error === 'Bucket not found') throw new StorageError('Kho file thiếu bucket');
    if (reply.status === 404 || (reply.status === 400 && String(body.statusCode) === '404')) return null;
    throw failed('đọc', reply);
  }

  async remove(path: string): Promise<void> {
    // Xóa theo danh sách: file không có thì Storage trả [] chứ không báo lỗi.
    const body = JSON.stringify({ prefixes: [path] });
    const headers = { 'content-type': 'application/json' };
    const reply = await this.request('DELETE', `object/${this.bucket()}`, body, headers, Math.min(REMOVE_TIMEOUT_MS, this.timeoutMs));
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
    timeoutMs = this.timeoutMs,
  ): Promise<Reply> {
    const { url, serviceRoleKey } = this.settings();
    try {
      const res = await this.fetchFn(`${url.replace(/\/+$/, '')}/storage/v1/${path}`, {
        method,
        headers: { apikey: serviceRoleKey, authorization: `Bearer ${serviceRoleKey}`, ...headers },
        body,
        redirect: 'error', // không mang khóa sang máy khác
        signal: AbortSignal.timeout(timeoutMs), // tính cả lúc đọc body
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

/** Storage có thể trả HTTP 400 kèm `statusCode: "404"` trong JSON; body không phải JSON thì coi như rỗng. */
function errorBody({ bytes }: Reply): { statusCode?: unknown; error?: unknown; code?: unknown } {
  try {
    return (JSON.parse(new TextDecoder().decode(bytes)) as object | null) ?? {};
  } catch {
    return {};
  }
}
