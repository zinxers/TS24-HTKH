// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const TOKEN = 'token-bi-mat-123';
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: TOKEN }) }) }));

const authService = { authenticate: vi.fn(), changePassword: vi.fn() };
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService }),
}));

const { AuthError, ValidationError } = await import('@ts24-htkh/core');
const { PUT } = await import('./password/route');

const USER = { id: 'u1', email: 'a@b.vn', fullName: 'A', role: 'staff', teamId: 't1', avatarKey: null };
const put = (body: unknown) =>
  PUT(
    new Request('http://localhost/api/v1/me/password', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.resetAllMocks();
  authService.authenticate.mockResolvedValue(USER);
});

describe('PUT /me/password', () => {
  it('chưa đăng nhập → 401', async () => {
    authService.authenticate.mockRejectedValue(new AuthError('Chưa đăng nhập'));
    expect((await put({ current: 'cu', next: '12345678' })).status).toBe(401);
    expect(authService.changePassword).not.toHaveBeenCalled();
  });

  it('mật khẩu mới 7 ký tự → 400', async () => {
    expect((await put({ current: 'cu', next: '1234567' })).status).toBe(400);
    expect(authService.changePassword).not.toHaveBeenCalled();
  });

  it('đúng → 204; dùng được khi đang phải đổi mật khẩu', async () => {
    const res = await put({ current: 'cu', next: '12345678' });
    expect(res.status).toBe(204);
    expect(authService.authenticate).toHaveBeenCalledWith(TOKEN, { allowPasswordChange: true });
    expect(authService.changePassword).toHaveBeenCalledWith(USER, TOKEN, 'cu', '12345678');
  });

  it('service từ chối → 400, giữ nguyên câu báo', async () => {
    authService.changePassword.mockRejectedValue(new ValidationError('Mật khẩu hiện tại không đúng'));
    const res = await put({ current: 'sai', next: '12345678' });
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe('Mật khẩu hiện tại không đúng');
  });
});
