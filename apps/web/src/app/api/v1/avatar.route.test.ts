// @vitest-environment node
import { AVATAR_MAX_BYTES } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieStore = { get: () => ({ name: 'c', value: 'token' }), set: () => {} };
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

const authService = { authenticate: vi.fn() };
const avatarService = { set: vi.fn(), remove: vi.fn(), read: vi.fn() };
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService, avatarService }),
}));

const { AuthError, NotFoundError } = await import('@ts24-htkh/core');
const mine = await import('./me/avatar/route');
const users = await import('./users/[id]/avatar/route');

const ID = '11111111-1111-4111-8111-111111111111';
const USER = { id: ID, email: 'm@example.com', fullName: 'M', role: 'staff', teamId: null, avatarKey: null };
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 1, 2]);
const ctx = (id = ID) => ({ params: Promise.resolve({ id }) });
const get = () => new Request(`http://localhost/api/v1/users/${ID}/avatar?v=k`);
const put = (body: BodyInit, type = 'image/jpeg') =>
  new Request('http://localhost/api/v1/me/avatar', {
    method: 'PUT',
    headers: { 'content-type': type },
    body,
    duplex: 'half',
  } as RequestInit);

/** Body chia khúc, không có Content-Length; đếm số khúc đã bị đọc. */
function chunked(chunk: number, count: number) {
  const state = { pulled: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(c) {
        state.pulled += 1;
        c.enqueue(new Uint8Array(chunk));
        if (state.pulled === count) c.close();
      },
      cancel() {
        state.cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, state };
}

beforeEach(() => {
  vi.resetAllMocks();
  authService.authenticate.mockResolvedValue(USER);
});

function expectNoService() {
  for (const fn of Object.values(avatarService)) expect(fn).not.toHaveBeenCalled();
}

describe('avatar routes', () => {
  it.each<[string, () => Promise<Response>]>([
    ['PUT', () => mine.PUT(put(JPEG))],
    ['DELETE', () => mine.DELETE()],
    ['GET', () => users.GET(get(), ctx())],
  ])('401 khi chưa đăng nhập: %s', async (_n, call) => {
    authService.authenticate.mockRejectedValue(new AuthError('Chưa đăng nhập'));
    expect((await call()).status).toBe(401);
    expectNoService();
  });

  it.each(['image/png', 'image/jpeg; charset=utf-8', 'application/json'])('PUT Content-Type %s → 400', async (type) => {
    const res = await mine.PUT(put(JPEG, type));
    expect(res.status).toBe(400);
    expectNoService();
  });

  it('PUT body chia khúc quá cỡ, không có Content-Length → 400, dừng đọc, không gọi service', async () => {
    const { stream, state } = chunked(64 * 1024, 100);
    const req = put(stream);
    expect(req.headers.has('content-length')).toBe(false);
    expect((await mine.PUT(req)).status).toBe(400);
    expect(state.pulled).toBeLessThan(5);
    expect(state.cancelled).toBe(true);
    expectNoService();
  });

  it('PUT body chia khúc đúng giới hạn → service nhận đủ byte', async () => {
    avatarService.set.mockResolvedValue(USER);
    expect((await mine.PUT(put(chunked(AVATAR_MAX_BYTES / 4, 4).stream))).status).toBe(200);
    expect(avatarService.set.mock.calls[0]![1]).toHaveLength(AVATAR_MAX_BYTES);
  });

  it('PUT không có body → service nhận 0 byte (service từ chối)', async () => {
    avatarService.set.mockResolvedValue(USER);
    await mine.PUT(new Request('http://localhost/x', { method: 'PUT', headers: { 'content-type': 'image/jpeg' } }));
    expect(avatarService.set.mock.calls[0]![1]).toHaveLength(0);
  });

  it('PUT, DELETE hợp lệ → { user }', async () => {
    const updated = { ...USER, avatarKey: 'moi' };
    avatarService.set.mockResolvedValue(updated);
    avatarService.remove.mockResolvedValue(USER);
    const res = await mine.PUT(put(JPEG));
    expect(await res.json()).toEqual({ user: updated });
    expect(avatarService.set).toHaveBeenCalledWith(USER, JPEG);
    expect(await (await mine.DELETE()).json()).toEqual({ user: USER });
    expect(avatarService.remove).toHaveBeenCalledWith(USER);
  });

  it('GET id không phải uuid → 400', async () => {
    expect((await users.GET(get(), ctx('../x'))).status).toBe(400);
    expectNoService();
  });

  it('GET hợp lệ: bytes và header', async () => {
    avatarService.read.mockResolvedValue(JPEG);
    const res = await users.GET(get(), ctx());
    expect(res.status).toBe(200);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('cache-control')).toBe('private, max-age=3600');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(avatarService.read).toHaveBeenCalledWith(USER, ID);
  });

  it('lỗi 404 và 500 không có max-age; 500 không lộ chi tiết', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    avatarService.read.mockRejectedValueOnce(new NotFoundError('Không có ảnh đại diện'));
    const missing = await users.GET(get(), ctx());
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control') ?? '').not.toContain('max-age');
    avatarService.read.mockRejectedValueOnce(new Error('Kho file báo lỗi 500'));
    const broken = await users.GET(get(), ctx());
    expect(broken.status).toBe(500);
    expect(broken.headers.get('cache-control') ?? '').not.toContain('max-age');
    expect(await broken.text()).not.toContain('Kho file');
    spy.mockRestore();
  });
});
