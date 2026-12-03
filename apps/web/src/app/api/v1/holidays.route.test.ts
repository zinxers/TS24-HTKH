// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieStore = { get: () => ({ name: 'c', value: 'token' }), set: () => {} };
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

const authService = { authenticate: vi.fn() };
const holidayService = { list: vi.fn(), add: vi.fn(), remove: vi.fn() };
const scheduleService = { get: vi.fn(), myWeek: vi.fn() };
const teamKpiService = { followUp: vi.fn() };
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService, holidayService, scheduleService, teamKpiService }),
}));

const { AuthError, ForbiddenError } = await import('@ts24-htkh/core');
const holidays = await import('./holidays/route');
const myWeek = await import('./schedules/my-week/route');
const month = await import('./schedules/[month]/route');
const followUp = await import('./teams/[id]/kpi/follow-up/route');

const HEAD = { id: 'h', email: 'h@example.com', fullName: 'H', role: 'head', teamId: null };
const MANAGER = { ...HEAD, id: 'm', role: 'manager', teamId: 't1' };
const TEAM = '11111111-1111-4111-8111-111111111111';
const req = (method = 'GET', q = '', body?: unknown) =>
  new Request(`http://localhost/api/v1/x${q}`, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
const msg = async (res: Response) => (await res.json()).error.message;

beforeEach(() => {
  vi.resetAllMocks();
  authService.authenticate.mockResolvedValue(HEAD);
});

describe('holidays routes', () => {
  it('401 khi chưa đăng nhập', async () => {
    authService.authenticate.mockRejectedValue(new AuthError('Chưa đăng nhập'));
    expect((await holidays.GET(req('GET', '?from=2027-01-01&to=2027-12-31'))).status).toBe(401);
    expect((await holidays.POST(req('POST', '', { from: '2027-01-01', name: 'A' }))).status).toBe(
      401,
    );
    expect((await holidays.DELETE(req('DELETE', '?from=2027-01-01&to=2027-01-01'))).status).toBe(
      401,
    );
    expect((await myWeek.GET()).status).toBe(401);
    expect(holidayService.list).not.toHaveBeenCalled();
  });

  it('GET trả { holidays }', async () => {
    holidayService.list.mockResolvedValue([{ day: '2027-01-01', name: 'Tết Dương lịch' }]);
    const res = await holidays.GET(req('GET', '?from=2027-01-01&to=2027-12-31'));
    expect(await res.json()).toEqual({ holidays: [{ day: '2027-01-01', name: 'Tết Dương lịch' }] });
    expect(holidayService.list).toHaveBeenCalledWith(HEAD, {
      from: '2027-01-01',
      to: '2027-12-31',
    });
  });

  it('Quản lý POST → 403, Trưởng phòng → 200', async () => {
    authService.authenticate.mockResolvedValue(MANAGER);
    holidayService.add.mockRejectedValue(new ForbiddenError('Chỉ Trưởng phòng được đổi ngày nghỉ'));
    const denied = await holidays.POST(req('POST', '', { from: '2027-01-01', name: 'A' }));
    expect(denied.status).toBe(403);
    expect(await msg(denied)).toBe('Chỉ Trưởng phòng được đổi ngày nghỉ');
    authService.authenticate.mockResolvedValue(HEAD);
    holidayService.add.mockResolvedValue([]);
    const ok = await holidays.POST(req('POST', '', { from: '2027-01-01', name: ' A ' }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ holidays: [] });
    expect(holidayService.add).toHaveBeenLastCalledWith(HEAD, { from: '2027-01-01', name: 'A' });
  });

  it('body sai → 400 tiếng Việt', async () => {
    const res = await holidays.POST(
      req('POST', '', { from: '2027-01-02', to: '2027-01-01', name: 'A' }),
    );
    expect(res.status).toBe(400);
    expect(await msg(res)).toBe('Đến ngày phải sau hoặc bằng Từ ngày');
    const empty = await holidays.POST(req('POST', '', { from: '2027-01-01', name: ' ' }));
    expect(await msg(empty)).toBe('Vui lòng nhập tên ngày nghỉ');
    expect(holidayService.add).not.toHaveBeenCalled();
  });

  it('DELETE trả { ok: true }', async () => {
    holidayService.remove.mockResolvedValue(undefined);
    const res = await holidays.DELETE(req('DELETE', '?from=2027-02-16&to=2027-02-22'));
    expect(await res.json()).toEqual({ ok: true });
    expect(holidayService.remove).toHaveBeenCalledWith(HEAD, {
      from: '2027-02-16',
      to: '2027-02-22',
    });
  });
});

describe('GET /schedules/my-week', () => {
  it('trả { line }', async () => {
    scheduleService.myWeek.mockResolvedValue('làm cả tuần, nghỉ T7 12/12');
    expect(await (await myWeek.GET()).json()).toEqual({ line: 'làm cả tuần, nghỉ T7 12/12' });
    expect(scheduleService.myWeek).toHaveBeenCalledWith(HEAD);
  });

  it('route [month] không nhận "my-week" là tháng (400, không gọi service)', async () => {
    const res = await month.GET(req(), { params: Promise.resolve({ month: 'my-week' }) });
    expect(res.status).toBe(400);
    expect(scheduleService.get).not.toHaveBeenCalled();
  });
});

describe('GET /teams/[id]/kpi/follow-up', () => {
  it('trả { followUp }', async () => {
    const f = { workdays: 3, todayMissing: null, people: [] };
    teamKpiService.followUp.mockResolvedValue(f);
    const res = await followUp.GET(req('GET', '?from=2026-12-16&to=2027-01-15'), {
      params: Promise.resolve({ id: TEAM }),
    });
    expect(await res.json()).toEqual({ followUp: f });
    expect(teamKpiService.followUp).toHaveBeenCalledWith(HEAD, TEAM, {
      from: '2026-12-16',
      to: '2027-01-15',
    });
  });
});
