/** Phần dùng chung của api-client: gọi fetch, đọc lỗi, tải file. Giao diện vẫn chỉ import `api-client.ts`. */
/** Lỗi từ API: code và message lấy nguyên từ JSON `{ error: { code, message } }`. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function throwApiError(res: Response): Promise<never> {
  const body: unknown = await res.json().catch(() => null);
  const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
  throw error?.code && error.message
    ? new ApiError(error.code, res.status, error.message)
    : new ApiError('INTERNAL', res.status, 'Lỗi hệ thống, vui lòng thử lại');
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/v1${path}`, { ...init, credentials: 'same-origin' });
  if (res.status === 204) return undefined as T;
  if (!res.ok) return throwApiError(res);
  return (await res.json().catch(() => null)) as T;
}

export const sendJson = (method: 'POST' | 'PATCH' | 'PUT', body: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
export const postJson = (body: unknown) => sendJson('POST', body);
export const patchJson = (body: unknown) => sendJson('PATCH', body);
export const putJson = (body: unknown) => sendJson('PUT', body);

/** Khóa mới mỗi lần đổi ảnh nên URL cũ trong cache không bị dùng lại. */
export const avatarUrl = (userId: string, avatarKey: string) => `/api/v1/users/${userId}/avatar?v=${avatarKey}`;

/** Chuỗi %-encode hỏng coi như không có. */
export function decodeOrNull(s: string | undefined): string | null {
  try {
    return s === undefined ? null : decodeURIComponent(s);
  } catch {
    return null;
  }
}

/** Tải file mẫu .xlsx; đọc `filename*` (tiếng Việt) trước, rồi `filename`. */
export async function downloadTemplate(url: string, fallback: string) {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) return throwApiError(res);
  const cd = res.headers.get('content-disposition') ?? '';
  const star = decodeOrNull(/filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1]);
  const fileName = star || /filename="([^"]+)"/.exec(cd)?.[1] || fallback;
  return { blob: await res.blob(), fileName };
}
