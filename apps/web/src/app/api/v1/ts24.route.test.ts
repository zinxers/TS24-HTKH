// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieStore = { get: () => ({ name: 'c', value: 'token' }), set: () => {} };
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

const authService = { authenticate: vi.fn() };
const ts24SessionService = { status: vi.fn(), login: vi.fn(), logout: vi.fn() };
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService, ts24SessionService }),
}));

const { AuthError, Ts24LoginError } = await import('@ts24-htkh/core');
const session = await import('./ts24/session/route');

const USER = { id: 'u', email: 'u@example.com', fullName: 'U', role: 'staff', teamId: null };
const req = (method: string, body?: unknown) =>
  new Request('http://localhost/api/v1/ts24/session', {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  authService.authenticate.mockResolvedValue(USER);
});

describe('/ts24/session', () => {
  it('401 khi chưa đăng nhập web', async () => {
    authService.authenticate.mockRejectedValue(new AuthError('Chưa đăng nhập'));
    expect((await session.GET()).status).toBe(401);
    expect((await session.POST(req('POST', { password: 'secret-pw' }))).status).toBe(401);
    expect((await session.DELETE()).status).toBe(401);
    expect(ts24SessionService.login).not.toHaveBeenCalled();
  });

  it('GET trả { status }', async () => {
    ts24SessionService.status.mockResolvedValue({ reachable: true, latencyMs: 5 });
    expect(await (await session.GET()).json()).toEqual({
      status: { reachable: true, latencyMs: 5 },
    });
    expect(ts24SessionService.status).toHaveBeenCalledWith(USER);
  });

  it('POST thiếu password → 400 tiếng Việt', async () => {
    const res = await session.POST(req('POST', {}));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/mật khẩu/i);
    expect(ts24SessionService.login).not.toHaveBeenCalled();
  });

  it('POST thành công trả { status }', async () => {
    ts24SessionService.login.mockResolvedValue({ reachable: true });
    const res = await session.POST(req('POST', { password: 'secret-pw' }));
    expect(await res.json()).toEqual({ status: { reachable: true } });
    expect(ts24SessionService.login).toHaveBeenCalledWith(USER, 'secret-pw');
  });

  it('Ts24LoginError → 400 TS24_LOGIN', async () => {
    ts24SessionService.login.mockRejectedValue(new Ts24LoginError('Mật khẩu TS24 không đúng'));
    const res = await session.POST(req('POST', { password: 'secret-pw' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('TS24_LOGIN');
  });

  it('lỗi 500 không in mật khẩu ra console.error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    ts24SessionService.login.mockRejectedValue(new Error('boom'));
    const res = await session.POST(req('POST', { password: 'secret-pw' }));
    expect(res.status).toBe(500);
    expect(JSON.stringify(spy.mock.calls)).not.toContain('secret-pw');
    spy.mockRestore();
  });

  it('DELETE trả { ok: true }', async () => {
    ts24SessionService.logout.mockResolvedValue(undefined);
    expect(await (await session.DELETE()).json()).toEqual({ ok: true });
    expect(ts24SessionService.logout).toHaveBeenCalledWith(USER);
  });
});
