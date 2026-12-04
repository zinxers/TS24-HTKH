// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieStore = { get: () => ({ name: 'c', value: 'token' }), set: () => {} };
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

const authService = { authenticate: vi.fn() };
const scheduleService = {
  get: vi.fn(),
  create: vi.fn(),
  saveDraft: vi.fn(),
  regenerate: vi.fn(),
  syncPeople: vi.fn(),
  publish: vi.fn(),
  file: vi.fn(),
  yearPlanFile: vi.fn(),
};
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService, scheduleService }),
}));

const { AuthError, ConflictError, ForbiddenError } = await import('@ts24-htkh/core');
const root = await import('./schedules/[month]/route');
const draft = await import('./schedules/[month]/draft/route');
const regenerate = await import('./schedules/[month]/regenerate/route');
const syncPeople = await import('./schedules/[month]/sync-people/route');
const publish = await import('./schedules/[month]/publish/route');
const file = await import('./schedules/[month]/file/route');
const yearPlan = await import('./schedules/year-plan/[year]/route');

const HEAD = { id: 'h', email: 'h@example.com', fullName: 'H', role: 'head', teamId: null };
const STAFF = { ...HEAD, id: 's', role: 'staff', teamId: 't1' };
const ctx = (month = '2026-12') => ({ params: Promise.resolve({ month }) });
const req = (method = 'GET', body?: unknown, q = '') =>
  new Request(`http://localhost/api/v1/schedules/x${q}`, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
const PLAN = {
  month: '2026-12',
  weeks: ['2026-12-04'],
  people: [
    {
      userId: '00000000-0000-4000-8000-000000000001',
      name: 'A',
      role: 'staff',
      teamId: null,
      teamName: null,
      weeks: [{ sat: true, pm: 0 }],
    },
  ],
};
const VIEW = {
  month: '2026-12',
  status: 'draft',
  published: null,
  publishedAt: null,
  publishedByName: null,
  holidays: [],
};

beforeEach(() => {
  vi.resetAllMocks();
  authService.authenticate.mockResolvedValue(HEAD);
});

describe('schedules routes', () => {
  it('401 khi chưa đăng nhập', async () => {
    authService.authenticate.mockRejectedValue(new AuthError('Chưa đăng nhập'));
    expect((await root.GET(req(), ctx())).status).toBe(401);
    expect((await file.GET(req(), ctx())).status).toBe(401);
    expect(scheduleService.get).not.toHaveBeenCalled();
  });

  it('400 tháng không hợp lệ', async () => {
    const res = await root.GET(req(), ctx('2026-13'));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe('Tháng không hợp lệ');
    expect(scheduleService.get).not.toHaveBeenCalled();
  });

  it('GET trả { schedule }', async () => {
    scheduleService.get.mockResolvedValue(VIEW);
    const res = await root.GET(req(), ctx());
    expect(await res.json()).toEqual({ schedule: VIEW });
    expect(scheduleService.get).toHaveBeenCalledWith(HEAD, '2026-12');
  });

  it('POST tạo tháng', async () => {
    scheduleService.create.mockResolvedValue(VIEW);
    expect((await root.POST(req('POST'), ctx())).status).toBe(200);
    expect(scheduleService.create).toHaveBeenCalledWith(HEAD, '2026-12');
  });

  it('403 Nhân viên PUT nháp', async () => {
    authService.authenticate.mockResolvedValue(STAFF);
    scheduleService.saveDraft.mockRejectedValue(
      new ForbiddenError('Chỉ Trưởng phòng được sửa lịch'),
    );
    expect((await draft.PUT(req('PUT', { plan: PLAN, version: 1 }), ctx())).status).toBe(403);
  });

  it('409 PUT nháp version cũ', async () => {
    scheduleService.saveDraft.mockRejectedValue(
      new ConflictError('Lịch vừa được sửa ở nơi khác, tải lại trang'),
    );
    const res = await draft.PUT(req('PUT', { plan: PLAN, version: 1 }), ctx());
    expect(res.status).toBe(409);
    expect(scheduleService.saveDraft).toHaveBeenCalledWith(HEAD, '2026-12', PLAN, 1);
  });

  it('400 PUT nháp body sai', async () => {
    expect(
      (await draft.PUT(req('PUT', { plan: { ...PLAN, month: 'x' }, version: 1 }), ctx())).status,
    ).toBe(400);
    expect((await draft.PUT(req('PUT', { plan: PLAN }), ctx())).status).toBe(400);
    expect(scheduleService.saveDraft).not.toHaveBeenCalled();
  });

  it.each<
    [
      string,
      (r: Request, c: ReturnType<typeof ctx>) => Promise<Response>,
      keyof typeof scheduleService,
    ]
  >([
    ['regenerate', regenerate.POST, 'regenerate'],
    ['sync-people', syncPeople.POST, 'syncPeople'],
    ['publish', publish.POST, 'publish'],
  ])('POST %s nhận { version }', async (_n, call, fn) => {
    scheduleService[fn].mockResolvedValue(VIEW);
    const res = await call(req('POST', { version: 3 }), ctx());
    expect(await res.json()).toEqual({ schedule: VIEW });
    expect(scheduleService[fn]).toHaveBeenCalledWith(HEAD, '2026-12', 3);
    expect((await call(req('POST', {}), ctx())).status).toBe(400);
  });

  it('GET file: 403 Nhân viên tải nháp, header tải file', async () => {
    authService.authenticate.mockResolvedValue(STAFF);
    scheduleService.file.mockRejectedValueOnce(
      new ForbiddenError('Chỉ Trưởng phòng được xem bản nháp'),
    );
    expect((await file.GET(req('GET', undefined, '?version=draft'), ctx())).status).toBe(403);
    expect(scheduleService.file).toHaveBeenCalledWith(STAFF, '2026-12', 'draft');
    scheduleService.file.mockResolvedValue({
      fileName: 'Lich-lam-viec-T12.2026.xlsx',
      bytes: new Uint8Array([1]),
    });
    const res = await file.GET(req(), ctx());
    expect(res.status).toBe(200);
    expect(scheduleService.file).toHaveBeenLastCalledWith(STAFF, '2026-12', 'published');
    expect(res.headers.get('content-disposition')).toContain(
      "filename*=UTF-8''Lich-lam-viec-T12.2026.xlsx",
    );
    expect((await file.GET(req('GET', undefined, '?version=x'), ctx())).status).toBe(400);
  });

  it('GET year-plan: 401, 400, 403, header tải file', async () => {
    const yctx = (year: string) => ({ params: Promise.resolve({ year }) });
    authService.authenticate.mockRejectedValueOnce(new AuthError('Chưa đăng nhập'));
    expect((await yearPlan.GET(req(), yctx('2027'))).status).toBe(401);
    for (const y of ['20x7', '2025']) {
      const res = await yearPlan.GET(req(), yctx(y));
      expect(res.status).toBe(400);
      expect((await res.json()).error.message).toBe('Năm không hợp lệ');
    }
    expect(scheduleService.yearPlanFile).not.toHaveBeenCalled();
    scheduleService.yearPlanFile.mockRejectedValueOnce(
      new ForbiddenError('Chỉ Trưởng phòng được sửa lịch'),
    );
    expect((await yearPlan.GET(req(), yctx('2027'))).status).toBe(403);
    scheduleService.yearPlanFile.mockResolvedValue({
      fileName: 'Ke-hoach-lich-lam-viec-2027.xlsx',
      bytes: new Uint8Array([1]),
    });
    const res = await yearPlan.GET(req(), yctx('2027'));
    expect(res.status).toBe(200);
    expect(scheduleService.yearPlanFile).toHaveBeenLastCalledWith(HEAD, 2027);
    expect(res.headers.get('content-type')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(res.headers.get('content-disposition')).toContain('Ke-hoach-lich-lam-viec-2027.xlsx');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});
