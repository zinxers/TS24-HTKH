// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieStore = { get: () => ({ name: 'c', value: 'token' }), set: () => {} };
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

const authService = { authenticate: vi.fn() };
const ts24TemplateService = { settings: vi.fn(), search: vi.fn(), save: vi.fn() };
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService, ts24TemplateService }),
}));

const { AuthError, Ts24AuthError } = await import('@ts24-htkh/core');
const settings = await import('./ts24/settings/route');
const search = await import('./ts24/search/route');
const templates = await import('./ts24/templates/[kind]/route');

const USER = { id: 'u', email: 'u@example.com', fullName: 'U', role: 'staff', teamId: null };
const searchReq = (qs: string) => new Request(`http://localhost/api/v1/ts24/search${qs}`);
const putReq = (body: unknown) =>
  new Request('http://localhost/api/v1/ts24/templates/ticket', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const ctx = (kind: string) => ({ params: Promise.resolve({ kind }) });

beforeEach(() => {
  vi.resetAllMocks();
  authService.authenticate.mockResolvedValue(USER);
});

describe('/ts24/settings', () => {
  it('401 khi chưa đăng nhập web', async () => {
    authService.authenticate.mockRejectedValue(new AuthError('Chưa đăng nhập'));
    expect((await settings.GET()).status).toBe(401);
  });
  it('trả { settings }', async () => {
    ts24TemplateService.settings.mockResolvedValue({ tags: [] });
    expect(await (await settings.GET()).json()).toEqual({ settings: { tags: [] } });
    expect(ts24TemplateService.settings).toHaveBeenCalledWith(USER);
  });
  it('Ts24AuthError → 401 TS24_AUTH', async () => {
    ts24TemplateService.settings.mockRejectedValue(new Ts24AuthError('hết hạn'));
    const res = await settings.GET();
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('TS24_AUTH');
  });
});

describe('/ts24/search', () => {
  it('field không hợp lệ → 400', async () => {
    expect((await search.GET(searchReq('?field=partner&q=a'))).status).toBe(400);
    expect(ts24TemplateService.search).not.toHaveBeenCalled();
  });
  it('thiếu q → 400', async () => {
    expect((await search.GET(searchReq('?field=tag'))).status).toBe(400);
  });
  it('hợp lệ trả { items }', async () => {
    ts24TemplateService.search.mockResolvedValue([{ id: 1, name: 'A' }]);
    const res = await search.GET(searchReq('?field=tag&q=a'));
    expect(await res.json()).toEqual({ items: [{ id: 1, name: 'A' }] });
    expect(ts24TemplateService.search).toHaveBeenCalledWith(USER, 'tag', 'a');
  });
  it('Ts24AuthError → 401 TS24_AUTH', async () => {
    ts24TemplateService.search.mockRejectedValue(new Ts24AuthError('hết hạn'));
    const res = await search.GET(searchReq('?field=tag&q=a'));
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('TS24_AUTH');
  });
});

describe('/ts24/templates/[kind]', () => {
  it('kind lạ → 400 tiếng Việt', async () => {
    const res = await templates.PUT(putReq({}), ctx('abc'));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/Template/);
    expect(ts24TemplateService.save).not.toHaveBeenCalled();
  });
  it('lưu thành công trả { template }', async () => {
    ts24TemplateService.save.mockResolvedValue({ abbrev: 'ab' });
    const res = await templates.PUT(putReq({ abbrev: 'ab' }), ctx('email'));
    expect(await res.json()).toEqual({ template: { abbrev: 'ab' } });
    expect(ts24TemplateService.save).toHaveBeenCalledWith(USER, 'email', { abbrev: 'ab' });
  });
  it('Ts24AuthError → 401 TS24_AUTH', async () => {
    ts24TemplateService.save.mockRejectedValue(new Ts24AuthError('hết hạn'));
    const res = await templates.PUT(putReq({}), ctx('ticket'));
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('TS24_AUTH');
  });
});
