import { isoDate } from '@ts24-htkh/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from './api-client';

const USER = { id: 'u1', email: 'a@b.vn', fullName: 'A', role: 'staff', teamId: 't1' };

function mockFetch(status: number, body?: unknown) {
  const fn = vi.fn(async () =>
    body === undefined ? new Response(null, { status }) : Response.json(body, { status }),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiClient tài khoản', () => {
  it('accounts.update gửi PATCH JSON, trả account', async () => {
    const fetch = mockFetch(200, { account: { id: 'a1' } });
    await expect(apiClient.accounts.update('a1', { fullName: 'B' })).resolves.toEqual({ id: 'a1' });
    expect(fetch).toHaveBeenCalledWith('/api/v1/accounts/a1', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fullName: 'B' }),
    });
  });

  it('accounts.remove gửi DELETE, 204 → undefined', async () => {
    const fetch = mockFetch(204);
    await expect(apiClient.accounts.remove('a1')).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith('/api/v1/accounts/a1', { method: 'DELETE', credentials: 'same-origin' });
  });

  it('me.changePassword gửi PUT JSON, 204 → undefined', async () => {
    const fetch = mockFetch(204);
    await expect(apiClient.me.changePassword('cu', 'mat-khau-moi')).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith('/api/v1/me/password', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ current: 'cu', next: 'mat-khau-moi' }),
    });
  });

  it('teams.list trả mảng team', async () => {
    mockFetch(200, { teams: [{ id: 't', name: 'T' }] });
    await expect(apiClient.teams.list()).resolves.toEqual([{ id: 't', name: 'T' }]);
  });
});

describe('apiClient.me ảnh đại diện', () => {
  it('setAvatar gửi PUT nguyên blob JPEG, trả user', async () => {
    const fetch = mockFetch(200, { user: USER });
    const blob = new Blob(['x'], { type: 'image/jpeg' });
    await expect(apiClient.me.setAvatar(blob)).resolves.toEqual(USER);
    expect(fetch).toHaveBeenCalledWith('/api/v1/me/avatar', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': 'image/jpeg' },
      body: blob,
    });
  });

  it('removeAvatar gửi DELETE, trả user', async () => {
    const fetch = mockFetch(200, { user: USER });
    await expect(apiClient.me.removeAvatar()).resolves.toEqual(USER);
    expect(fetch).toHaveBeenCalledWith('/api/v1/me/avatar', { method: 'DELETE', credentials: 'same-origin' });
  });
});

describe('apiClient.auth', () => {
  it('login gửi JSON, credentials same-origin, trả user', async () => {
    const fetch = mockFetch(200, { user: USER });
    await expect(apiClient.auth.login({ email: 'a@b.vn', password: 'x' })).resolves.toEqual(USER);
    expect(fetch).toHaveBeenCalledWith('/api/v1/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.vn', password: 'x' }),
    });
  });

  it('401 → ApiError có code, status, message từ API', async () => {
    mockFetch(401, { error: { code: 'AUTH', message: 'm' } });
    const error = await apiClient.auth.me().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'AUTH', status: 401, message: 'm' });
  });

  it('lỗi không phải JSON → ApiError INTERNAL', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Bad Gateway', { status: 502 })));
    await expect(apiClient.auth.me()).rejects.toMatchObject({
      code: 'INTERNAL',
      status: 502,
      message: 'Lỗi hệ thống, vui lòng thử lại',
    });
  });

  it('logout 204 → không lỗi', async () => {
    const fetch = mockFetch(204);
    await expect(apiClient.auth.logout()).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin' });
  });
});

describe('apiClient.reports.reconcileFile', () => {
  const range = { from: isoDate('2026-10-16'), to: isoDate('2026-11-15') };

  it.each([
    [`attachment; filename="a.xlsx"; filename*=UTF-8''%C4%90%E1%BB%91i.xlsx`, 'Đối.xlsx'],
    [`attachment; filename="a.xlsx"; filename*=UTF-8''%E0%A4%A`, 'a.xlsx'],
    [`attachment; filename*=UTF-8''%E0%A4%A`, 'doi-soat.xlsx'],
    ['attachment; filename="a.xlsx"', 'a.xlsx'],
    [null, 'doi-soat.xlsx'],
  ])('content-disposition %s → %s', async (cd, fileName) => {
    const headers = cd === null ? undefined : { 'content-disposition': cd };
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 200, headers })));
    await expect(apiClient.reports.reconcileFile(range)).resolves.toMatchObject({ fileName });
  });

  it('403 → ApiError', async () => {
    mockFetch(403, { error: { code: 'FORBIDDEN', message: 'm' } });
    const error = await apiClient.reports.reconcileFile(range).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 403 });
  });
});

describe('apiClient lịch làm việc', () => {
  it('get, saveDraft, publish gọi đúng URL và body', async () => {
    const fetch = mockFetch(200, { schedule: { month: '2026-12' } });
    await expect(apiClient.schedule.get('2026-12')).resolves.toEqual({ month: '2026-12' });
    expect(fetch).toHaveBeenLastCalledWith('/api/v1/schedules/2026-12', { credentials: 'same-origin' });
    const plan = { month: '2026-12', weeks: [], people: [] } as never;
    await apiClient.schedule.saveDraft('2026-12', plan, 2);
    expect(fetch).toHaveBeenLastCalledWith('/api/v1/schedules/2026-12/draft', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ plan, version: 2 }),
    });
    await apiClient.schedule.create('2026-12');
    expect(fetch).toHaveBeenLastCalledWith('/api/v1/schedules/2026-12', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    for (const [fn, path] of [
      ['regenerate', 'regenerate'],
      ['syncPeople', 'sync-people'],
      ['publish', 'publish'],
    ] as const) {
      await apiClient.schedule[fn]('2026-12', 4);
      expect(fetch).toHaveBeenLastCalledWith(`/api/v1/schedules/2026-12/${path}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ version: 4 }),
      });
    }
  });

  it('file đọc filename*', async () => {
    const fetch = vi.fn(
      async () =>
        new Response(new Uint8Array([1]), {
          headers: { 'content-disposition': "attachment; filename=\"a.xlsx\"; filename*=UTF-8''L%E1%BB%8Bch.xlsx" },
        }),
    );
    vi.stubGlobal('fetch', fetch);
    const r = await apiClient.schedule.file('2026-12', 'draft');
    expect(r.fileName).toBe('Lịch.xlsx');
    expect(fetch).toHaveBeenCalledWith('/api/v1/schedules/2026-12/file?version=draft', { credentials: 'same-origin' });
  });
});

describe('apiClient ngày lễ, Tuần này, theo dõi báo cáo', () => {
  const range = { from: isoDate('2027-01-01'), to: isoDate('2027-12-31') };
  it('holidays list, add, remove', async () => {
    const fetch = mockFetch(200, { holidays: [{ day: '2027-01-01', name: 'A' }], ok: true });
    await expect(apiClient.holidays.list(range)).resolves.toEqual([{ day: '2027-01-01', name: 'A' }]);
    expect(fetch).toHaveBeenLastCalledWith('/api/v1/holidays?from=2027-01-01&to=2027-12-31', {
      credentials: 'same-origin',
    });
    await apiClient.holidays.add({ from: isoDate('2027-01-01'), name: 'A' });
    expect(fetch).toHaveBeenLastCalledWith('/api/v1/holidays', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ from: '2027-01-01', name: 'A' }),
    });
    await apiClient.holidays.remove(range);
    expect(fetch).toHaveBeenLastCalledWith('/api/v1/holidays?from=2027-01-01&to=2027-12-31', {
      method: 'DELETE',
      credentials: 'same-origin',
    });
  });
  it('schedule.myWeek và kpi.followUp', async () => {
    const fetch = mockFetch(200, { line: 'x', followUp: { workdays: 1 } });
    await expect(apiClient.schedule.myWeek()).resolves.toBe('x');
    expect(fetch).toHaveBeenLastCalledWith('/api/v1/schedules/my-week', { credentials: 'same-origin' });
    await expect(apiClient.kpi.followUp('t1', range)).resolves.toEqual({ workdays: 1 });
    expect(fetch).toHaveBeenLastCalledWith('/api/v1/teams/t1/kpi/follow-up?from=2027-01-01&to=2027-12-31', {
      credentials: 'same-origin',
    });
  });
});

describe('apiClient đánh giá nhân viên', () => {
  const ROWS = [{ userId: 'u1', version: 1 }] as never;
  it.each<[string, () => Promise<unknown>, string, string | undefined, unknown]>([
    ['get', () => apiClient.evaluation.get('2026-12'), '', undefined, undefined],
    ['save', () => apiClient.evaluation.save('2026-12', ROWS), '/rows', 'PUT', { rows: ROWS }],
    ['submit', () => apiClient.evaluation.submit('2026-12', 't1'), '/submit', 'POST', { teamId: 't1' }],
    ['addPerson', () => apiClient.evaluation.addPerson('2026-12', 'u1'), '/people', 'POST', { userId: 'u1' }],
    ['approve', () => apiClient.evaluation.approve('2026-12', 4), '/approve', 'POST', { version: 4 }],
  ])('%s gọi đúng đường dẫn, trả bảng', async (_n, call, path, method, body) => {
    const fetch = mockFetch(200, { evaluation: { version: 5 } });
    await expect(call()).resolves.toEqual({ version: 5 });
    expect(fetch).toHaveBeenCalledExactlyOnceWith(`/api/v1/evaluations/2026-12${path}`, {
      credentials: 'same-origin',
      ...(method && { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  });

  it('file tải về với tên từ server', async () => {
    const fetch = vi.fn(async () => new Response('x', { headers: { 'content-disposition': 'attachment; filename="a.xlsx"' } }));
    vi.stubGlobal('fetch', fetch);
    expect((await apiClient.evaluation.file('2026-12')).fileName).toBe('a.xlsx');
    expect(fetch).toHaveBeenCalledWith('/api/v1/evaluations/2026-12/file', { credentials: 'same-origin' });
  });
});
