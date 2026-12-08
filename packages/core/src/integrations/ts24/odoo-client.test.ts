import { describe, expect, it, vi } from 'vitest';
import { Ts24AuthError, Ts24ConnError, Ts24Error, Ts24LoginError } from '../../errors';
import { OdooClient } from './odoo-client';

const BASE = 'https://ts24.test';
const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init });
const rpcError = (error: unknown) => json({ jsonrpc: '2.0', id: 1, error });

const caught = (p: Promise<unknown>): Promise<Error> =>
  p.then(() => { throw new Error("không ném lỗi"); }, (e: Error) => e);

const make = (impl: (url: string, init: RequestInit) => Promise<Response>, timeoutMs?: number) => {
  const fetch = vi.fn(impl) as unknown as typeof globalThis.fetch & ReturnType<typeof vi.fn>;
  return { fetch, client: new OdooClient({ baseUrl: BASE, db: 'db1', fetch, timeoutMs }) };
};

describe('authenticate', () => {
  it('lấy session_id đúng dù x_session_id đứng trước', async () => {
    const headers = new Headers();
    headers.append('set-cookie', 'x_session_id=bad; Path=/');
    headers.append('set-cookie', 'session_id=abc123; Path=/; HttpOnly');
    const { client, fetch } = make(async () =>
      json({ result: { uid: 7, name: 'An', username: 'an@ts24.vn' } }, { headers }),
    );
    await expect(client.authenticate('an@ts24.vn', 'secret-pw')).resolves.toEqual({
      sessionId: 'abc123',
      uid: 7,
      name: 'An',
      username: 'an@ts24.vn',
    });
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/web/session/authenticate`);
    expect(JSON.parse(init.body as string)).toEqual({
      jsonrpc: '2.0',
      method: 'call',
      params: { db: 'db1', login: 'an@ts24.vn', password: 'secret-pw' },
      id: 1,
    });
  });

  it('AccessDenied → Ts24LoginError', async () => {
    const { client } = make(async () => rpcError({ code: 200, message: 'x', data: { name: 'odoo.exceptions.AccessDenied' } }));
    const err = await caught(client.authenticate('a@b.c', 'secret-pw'));
    expect(err).toBeInstanceOf(Ts24LoginError);
    expect(err.message).toBe('Mật khẩu TS24 không đúng');
  });

  it.each([
    ['thiếu cookie', { result: { uid: 7, name: 'An', username: 'a' } }, undefined],
    ['thiếu uid', { result: { uid: false } }, 'session_id=abc123; Path=/'],
  ])('%s → Ts24Error', async (_n, body, cookie) => {
    const headers = new Headers();
    if (cookie) headers.append('set-cookie', cookie);
    const { client } = make(async () => json(body, { headers }));
    const err = await caught(client.authenticate('a@b.c', 'secret-pw'));
    expect(err).toBeInstanceOf(Ts24Error);
    expect(err.message).toBe('TS24 báo lỗi: không nhận được phiên đăng nhập');
  });
});

describe('callKw', () => {
  it('gửi đúng URL, params và Cookie', async () => {
    const { client, fetch } = make(async () => json({ result: [{ id: 1 }] }));
    await expect(
      client.callKw('abc123', 'res.users', 'search_read', [[['id', '=', 1]]], { limit: 1 }),
    ).resolves.toEqual([{ id: 1 }]);
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/web/dataset/call_kw/res.users/search_read`);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Cookie).toBe('session_id=abc123');
    expect(JSON.parse(init.body as string).params).toEqual({
      model: 'res.users',
      method: 'search_read',
      args: [[['id', '=', 1]]],
      kwargs: { limit: 1 },
    });
  });

  it.each([
    ['code 100', json({ error: { code: 100, message: 'Odoo Session Expired', data: {} } })],
    ['SessionExpiredException', json({ error: { code: 200, data: { name: 'odoo.http.SessionExpiredException' } } })],
    ['HTTP 404 HTML', new Response('<html>Not found</html>', { status: 404 })],
  ])('%s → Ts24AuthError', async (_n, res) => {
    const { client } = make(async () => res);
    await expect(client.callKw('abc123', 'm', 'x', [])).rejects.toBeInstanceOf(Ts24AuthError);
  });

  it('lỗi khác → Ts24Error kèm message Odoo', async () => {
    const { client } = make(async () => rpcError({ code: 200, message: 'Odoo Server Error', data: { message: 'Thiếu trường' } }));
    const err = await caught(client.callKw('abc123', 'm', 'x', []));
    expect(err).toBeInstanceOf(Ts24Error);
    expect(err.message).toBe('TS24 báo lỗi: Thiếu trường');
  });

  it('network error and timeout give Ts24ConnError: lỗi mạng', async () => {
    const { client } = make(async () => {
      throw new TypeError('fetch failed abc123');
    });
    const err = await caught(client.callKw('abc123', 'm', 'x', []));
    expect(err).toBeInstanceOf(Ts24ConnError);
    expect(err).toBeInstanceOf(Ts24Error);
    expect(err).toMatchObject({ code: 'TS24', status: 502 });
    expect(err.message).toBe('Không kết nối được TS24, vui lòng thử lại');
  });

  it('network error and timeout give Ts24ConnError: thân không phải JSON (502 proxy)', async () => {
    const { client } = make(async () => new Response('<html>Bad Gateway</html>', { status: 502 }));
    await expect(client.callKw('abc123', 'm', 'x', [])).rejects.toBeInstanceOf(Ts24ConnError);
  });

  it('network error and timeout give Ts24ConnError: timeout, nhanh', async () => {
    const { client } = make(
      (_u, init) =>
        new Promise((_res, rej) => {
          init.signal!.addEventListener('abort', () => rej(init.signal!.reason));
        }),
      20,
    );
    const t = Date.now();
    const err = await caught(client.callKw('abc123', 'm', 'x', []));
    expect(err).toBeInstanceOf(Ts24ConnError);
    expect(err.message).toBe('Không kết nối được TS24, vui lòng thử lại');
    expect(Date.now() - t).toBeLessThan(1000);
  });

  it('lỗi không chứa sid hay mật khẩu', async () => {
    const { client } = make(async () => rpcError({ code: 200, message: 'boom', data: { message: 'boom' } }));
    const errs = [
      await caught(client.callKw('abc123', 'm', 'x', ['secret-pw'])),
      await caught(client.authenticate('a@b.c', 'secret-pw')),
    ];
    for (const e of errs) {
      expect(String(e)).not.toMatch(/abc123|secret-pw/);
      expect(e.message).not.toMatch(/abc123|secret-pw/);
    }
  });
});

describe('sessionInfo, destroy, versionInfo', () => {
  it('sessionInfo', async () => {
    const { client, fetch } = make(async () => json({ result: { uid: 7, name: 'An', username: 'a@b.c', extra: 1 } }));
    await expect(client.sessionInfo('abc123')).resolves.toEqual({ uid: 7, name: 'An', username: 'a@b.c' });
    expect((fetch.mock.calls[0] as [string])[0]).toBe(`${BASE}/web/session/get_session_info`);
  });

  it('sessionInfo uid rỗng → Ts24AuthError', async () => {
    const { client } = make(async () => json({ result: { uid: false } }));
    await expect(client.sessionInfo('abc123')).rejects.toBeInstanceOf(Ts24AuthError);
  });

  it('destroy', async () => {
    const { client, fetch } = make(async () => json({ result: null }));
    await expect(client.destroy('abc123')).resolves.toBeUndefined();
    expect((fetch.mock.calls[0] as [string])[0]).toBe(`${BASE}/web/session/destroy`);
  });

  it('versionInfo không gửi Cookie', async () => {
    const { client, fetch } = make(async () => json({ result: { server_version: '15.0' } }));
    await expect(client.versionInfo()).resolves.toEqual({ serverVersion: '15.0' });
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/web/webclient/version_info`);
    expect((init.headers as Record<string, string>).Cookie).toBeUndefined();
  });
});
