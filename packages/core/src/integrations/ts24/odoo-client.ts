import { Ts24AuthError, Ts24ConnError, Ts24Error, Ts24LoginError } from '../../errors';

export interface OdooClientOptions {
  baseUrl: string;
  db: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

interface RpcError {
  code?: number;
  message?: string;
  data?: { name?: string; message?: string };
}

const CONN_MSG = 'Không kết nối được TS24, vui lòng thử lại';

export class OdooClient {
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly opts: OdooClientOptions) {
    this.fetchFn = opts.fetch ?? ((u, i) => fetch(u, i));
    this.timeoutMs = opts.timeoutMs ?? 30000;
  }

  async authenticate(login: string, password: string) {
    const { result, res } = await this.post<{ uid?: number | false; name?: string; username?: string }>(
      '/web/session/authenticate',
      { db: this.opts.db, login, password },
      undefined,
      true,
    );
    // Lấy đúng session_id, không nhầm x_session_id
    const cookies = res.headers.getSetCookie().join('\n');
    const sessionId = /(?:^|[\s,;])session_id=([^;\s]+)/.exec(cookies)?.[1];
    if (!sessionId || !result?.uid) throw new Ts24Error('TS24 báo lỗi: không nhận được phiên đăng nhập');
    return { sessionId, uid: result.uid, name: result.name ?? '', username: result.username ?? '' };
  }

  async sessionInfo(sessionId: string) {
    const { result } = await this.post<{ uid?: number | false; name?: string; username?: string }>(
      '/web/session/get_session_info',
      {},
      sessionId,
    );
    if (!result?.uid) throw new Ts24AuthError();
    return { uid: result.uid, name: result.name ?? '', username: result.username ?? '' };
  }

  async destroy(sessionId: string): Promise<void> {
    await this.post('/web/session/destroy', {}, sessionId);
  }

  async versionInfo() {
    const { result } = await this.post<{ server_version?: string }>('/web/webclient/version_info', {});
    return { serverVersion: result?.server_version ?? '' };
  }

  async callKw<T>(
    sessionId: string,
    model: string,
    method: string,
    args: unknown[],
    kwargs: Record<string, unknown> = {},
  ): Promise<T> {
    const { result } = await this.post<T>(
      `/web/dataset/call_kw/${model}/${method}`,
      { model, method, args, kwargs },
      sessionId,
    );
    return result as T;
  }

  private async post<T>(path: string, params: unknown, sessionId?: string, isLogin = false) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sessionId) headers.Cookie = `session_id=${sessionId}`;
    let res: Response;
    try {
      res = await this.fetchFn(`${this.opts.baseUrl}${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params, id: 1 }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      // Không đưa lỗi gốc vào message: có thể chứa URL/sid
      throw new Ts24ConnError(CONN_MSG);
    }
    let body: { result?: T; error?: RpcError };
    try {
      body = (await res.json()) as typeof body;
    } catch {
      if (sessionId && res.status === 404) throw new Ts24AuthError();
      throw new Ts24ConnError(CONN_MSG);
    }
    if (body.error) throw this.mapError(body.error, isLogin);
    return { result: body.result, res };
  }

  private mapError(err: RpcError, isLogin: boolean) {
    const name = err.data?.name;
    if (err.code === 100 || name === 'odoo.http.SessionExpiredException') return new Ts24AuthError();
    if (isLogin && name === 'odoo.exceptions.AccessDenied') return new Ts24LoginError('Mật khẩu TS24 không đúng');
    return new Ts24Error(`TS24 báo lỗi: ${err.data?.message || err.message || ''}`);
  }
}
