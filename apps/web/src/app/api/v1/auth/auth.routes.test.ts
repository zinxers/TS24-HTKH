// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface CookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string;
  path?: string;
  maxAge?: number;
}

const jar = new Map<string, { value: string; options: CookieOptions }>();
const cookieStore = {
  get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
  set: (name: string, value: string, options: CookieOptions) => jar.set(name, { value, options }),
};
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

const service = {
  login: vi.fn(),
  authenticate: vi.fn(),
  logout: vi.fn(),
};
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService: service }),
}));

const { AuthError, PasswordChangeRequiredError } = await import('@ts24-htkh/core');
const login = await import('./login/route');
const logout = await import('./logout/route');
const me = await import('./me/route');

const COOKIE = '__Host-ts24-htkh-session';
const USER = { id: 'u1', email: 'a@b.vn', fullName: 'A', role: 'staff', teamId: 't1' };
const TOKEN = 'token-bi-mat-123';

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
const postLogout = (headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/v1/auth/logout', { method: 'POST', headers });

beforeEach(() => {
  jar.clear();
  vi.resetAllMocks();
});

describe('POST /auth/login', () => {
  it('đúng → 200, đặt cookie phiên, body không có token', async () => {
    service.login.mockResolvedValue({ token: TOKEN, user: USER });
    const res = await login.POST(post({ email: ' a@b.vn ', password: 'x' }));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ user: USER });
    expect(text).not.toContain(TOKEN);
    expect(service.login).toHaveBeenCalledWith('a@b.vn', 'x', false);
    const cookie = jar.get(COOKIE)!;
    expect(cookie.value).toBe(TOKEN);
    expect(cookie.options).toEqual({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
    expect(cookie.options.maxAge).toBeUndefined();
  });

  it('ghi nhớ → service nhận true, cookie Max-Age 30 ngày', async () => {
    service.login.mockResolvedValue({ token: TOKEN, user: USER });
    const res = await login.POST(post({ email: 'a@b.vn', password: 'x', remember: true }));
    expect(res.status).toBe(200);
    expect(service.login).toHaveBeenCalledWith('a@b.vn', 'x', true);
    expect(jar.get(COOKIE)!.options).toEqual({ httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 2592000 });
  });

  it('remember sai kiểu → 400', async () => {
    const res = await login.POST(post({ email: 'a@b.vn', password: 'x', remember: 'true' }));
    expect(res.status).toBe(400);
    expect(service.login).not.toHaveBeenCalled();
  });

  it('đăng xuất xóa được cookie ghi nhớ', async () => {
    service.login.mockResolvedValue({ token: TOKEN, user: USER });
    await login.POST(post({ email: 'a@b.vn', password: 'x', remember: true }));
    service.logout.mockResolvedValue(undefined);
    await logout.POST(postLogout());
    expect(jar.get(COOKIE)).toEqual({ value: '', options: { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 } });
  });

  it('thiếu mật khẩu → 400', async () => {
    const res = await login.POST(post({ email: 'a@b.vn' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('VALIDATION');
    expect(service.login).not.toHaveBeenCalled();
  });

  it('body không phải JSON → 400', async () => {
    const req = new Request('http://localhost/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'khong-json' });
    expect((await login.POST(req)).status).toBe(400);
  });

  it.each(['cross-site', 'same-site'])('sec-fetch-site %s → 403, không gọi service, không đặt cookie', async (site) => {
    const res = await login.POST(post({ email: 'a@b.vn', password: 'x' }, { 'sec-fetch-site': site }));
    expect(res.status).toBe(403);
    expect((await res.json()).error.message).toBe('Yêu cầu không hợp lệ');
    expect(service.login).not.toHaveBeenCalled();
    expect(jar.has(COOKIE)).toBe(false);
  });

  it.each(['same-origin', 'none'])('sec-fetch-site %s → 200', async (site) => {
    service.login.mockResolvedValue({ token: TOKEN, user: USER });
    expect((await login.POST(post({ email: 'a@b.vn', password: 'x' }, { 'sec-fetch-site': site }))).status).toBe(200);
  });

  it('content-type không phải JSON → 400, không gọi service', async () => {
    const res = await login.POST(post({ email: 'a@b.vn', password: 'x' }, { 'content-type': 'text/plain' }));
    expect(res.status).toBe(400);
    expect(service.login).not.toHaveBeenCalled();
  });

  it('AuthError → 401, không đặt cookie', async () => {
    service.login.mockRejectedValue(new AuthError('Email hoặc mật khẩu không đúng'));
    const res = await login.POST(post({ email: 'a@b.vn', password: 'sai' }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: 'AUTH', message: 'Email hoặc mật khẩu không đúng' } });
    expect(jar.has(COOKIE)).toBe(false);
  });
});

describe('GET /auth/me', () => {
  it('không cookie → 401', async () => {
    service.authenticate.mockRejectedValue(new AuthError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại'));
    const res = await me.GET();
    expect(res.status).toBe(401);
    expect(service.authenticate).toHaveBeenCalledWith(undefined, undefined);
  });

  it('tài khoản bị khóa → 401 câu khóa', async () => {
    jar.set(COOKIE, { value: TOKEN, options: {} });
    service.authenticate.mockRejectedValue(new AuthError('Tài khoản đã bị khóa, liên hệ Quản lý hoặc Trưởng phòng'));
    const res = await me.GET();
    expect(res.status).toBe(401);
    expect((await res.json()).error.message).toBe('Tài khoản đã bị khóa, liên hệ Quản lý hoặc Trưởng phòng');
  });

  it('phải đổi mật khẩu → 403, mã PASSWORD_CHANGE_REQUIRED', async () => {
    jar.set(COOKIE, { value: TOKEN, options: {} });
    service.authenticate.mockRejectedValue(new PasswordChangeRequiredError());
    const res = await me.GET();
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('PASSWORD_CHANGE_REQUIRED');
  });

  it('tài khoản hoạt động → 200 { user }', async () => {
    jar.set(COOKIE, { value: TOKEN, options: {} });
    service.authenticate.mockResolvedValue(USER);
    const res = await me.GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: USER });
    expect(service.authenticate).toHaveBeenCalledWith(TOKEN, undefined);
  });
});

describe('POST /auth/logout', () => {
  it('có cookie → 204, xóa phiên và cookie', async () => {
    jar.set(COOKIE, { value: TOKEN, options: {} });
    service.logout.mockResolvedValue(undefined);
    const res = await logout.POST(postLogout());
    expect(res.status).toBe(204);
    expect(service.logout).toHaveBeenCalledWith(TOKEN);
    expect(jar.get(COOKIE)).toEqual({
      value: '',
      options: { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 },
    });
  });

  it('không cookie → 204', async () => {
    service.logout.mockResolvedValue(undefined);
    const res = await logout.POST(postLogout());
    expect(res.status).toBe(204);
    expect(service.logout).toHaveBeenCalledWith(undefined);
  });

  it.each(['cross-site', 'same-site'])('sec-fetch-site %s → 403, phiên và cookie giữ nguyên', async (site) => {
    jar.set(COOKIE, { value: TOKEN, options: {} });
    const res = await logout.POST(postLogout({ 'sec-fetch-site': site }));
    expect(res.status).toBe(403);
    expect(service.logout).not.toHaveBeenCalled();
    expect(jar.get(COOKIE)).toEqual({ value: TOKEN, options: {} });
  });
});
