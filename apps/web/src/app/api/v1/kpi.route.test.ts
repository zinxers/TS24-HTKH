// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieStore = { get: () => ({ name: 'c', value: 'token' }), set: () => {} };
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

const authService = { authenticate: vi.fn() };
const kpiReportService = { submit: vi.fn(), mine: vi.fn() };
const kpiRateService = { list: vi.fn(), set: vi.fn() };
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService, kpiReportService, kpiRateService }),
}));

const { AuthError, ForbiddenError } = await import('@ts24-htkh/core');
const { KENH } = await import('@ts24-htkh/shared');
const reports = await import('./kpi-reports/route');
const mine = await import('./kpi-reports/mine/route');
const rates = await import('./kpi-rates/route');

const USER = { id: 'u1', email: 's@example.com', fullName: 'S', role: 'staff', teamId: null };
const req = (method: string, body?: unknown, url = 'http://localhost/api/v1/x') =>
  new Request(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
const mineUrl = (q: string) => `http://localhost/api/v1/kpi-reports/mine${q}`;
const RATES = Object.fromEntries(KENH.map((k) => [k, 1000]));

beforeEach(() => {
  vi.resetAllMocks();
  authService.authenticate.mockResolvedValue(USER);
});

describe('401 khi chưa đăng nhập', () => {
  const cases: [string, () => Promise<Response>][] = [
    ['POST kpi-reports', () => reports.POST(req('POST', { rows: [{}] }))],
    ['GET mine', () => mine.GET(req('GET', undefined, mineUrl('?from=2026-11-01&to=2026-11-02')))],
    ['GET kpi-rates', () => rates.GET()],
    ['PUT kpi-rates', () => rates.PUT(req('PUT', { from: '2026-12-01', rates: RATES }))],
  ];
  it.each(cases)('%s', async (_n, call) => {
    authService.authenticate.mockRejectedValue(new AuthError('Chưa đăng nhập'));
    expect((await call()).status).toBe(401);
    for (const fn of [kpiReportService.submit, kpiReportService.mine, kpiRateService.list, kpiRateService.set]) {
      expect(fn).not.toHaveBeenCalled();
    }
  });
});

describe('POST /kpi-reports', () => {
  it.each([
    ['không phải JSON', 'x{', 'Dữ liệu không hợp lệ'],
    ['rows rỗng', { rows: [] }, 'Không có dòng nào để gửi'],
    ['quá 300 dòng', { rows: Array(301).fill({}) }, 'Mỗi lần gửi tối đa 300 dòng'],
  ])('400 khi %s', async (_n, body, message) => {
    const res = await reports.POST(req('POST', body));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe(message);
    expect(kpiReportService.submit).not.toHaveBeenCalled();
  });

  it('400 khi rows không phải mảng', async () => {
    expect((await reports.POST(req('POST', { rows: 'a' }))).status).toBe(400);
    expect(kpiReportService.submit).not.toHaveBeenCalled();
  });

  it('phần tử rác: 200 và chuyển nguyên rows cho service', async () => {
    const rows = [null, 5, 'x', [], { rowId: 1 }];
    const result = { createdAt: 't', results: [] };
    kpiReportService.submit.mockResolvedValue(result);
    const res = await reports.POST(req('POST', { rows }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(result);
    expect(kpiReportService.submit).toHaveBeenCalledWith(USER, rows, undefined);
  });

  it('có userId: chuyển id chủ nháp cho service', async () => {
    const userId = '00000000-0000-4000-8000-000000000001';
    kpiReportService.submit.mockResolvedValue({ createdAt: 't', results: [] });
    await reports.POST(req('POST', { rows: [{}], userId }));
    expect(kpiReportService.submit).toHaveBeenCalledWith(USER, [{}], userId);
  });
});

describe('GET /kpi-reports/mine', () => {
  it.each([
    ['', 'Ngày không hợp lệ'],
    ['?to=2026-11-01', 'Ngày không hợp lệ'],
    ['?from=bad&to=2026-11-02', 'Ngày không hợp lệ'],
    ['?from=2026-11-05&to=2026-11-01', 'Từ ngày phải trước hoặc bằng Đến ngày'],
    ['?from=2024-01-01&to=2026-11-01', 'Khoảng ngày tối đa 400 ngày'],
  ])('400 với query %s', async (q, message) => {
    const res = await mine.GET(req('GET', undefined, mineUrl(q)));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe(message);
    expect(kpiReportService.mine).not.toHaveBeenCalled();
  });

  it('200 { kpi }', async () => {
    kpiReportService.mine.mockResolvedValue({ total: 1 });
    const res = await mine.GET(req('GET', undefined, mineUrl('?from=2026-11-01&to=2026-11-02')));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ kpi: { total: 1 } });
    expect(kpiReportService.mine).toHaveBeenCalledWith(USER, { from: '2026-11-01', to: '2026-11-02' });
  });
});

describe('/kpi-rates', () => {
  it('GET 200 { versions }', async () => {
    kpiRateService.list.mockResolvedValue([{ from: '2026-01-01' }]);
    const res = await rates.GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ versions: [{ from: '2026-01-01' }] });
  });

  it('PUT 400 khi body sai', async () => {
    expect((await rates.PUT(req('PUT', { from: 'x' }))).status).toBe(400);
    expect((await rates.PUT(req('PUT', 'x{'))).status).toBe(400);
    const bad = await rates.PUT(req('PUT', { from: '2026-12-01', rates: { ...RATES, [KENH[0]]: 1.5 } }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.message).toBe('Đơn giá phải là số nguyên từ 0 đến 1.000.000');
    expect(kpiRateService.set).not.toHaveBeenCalled();
  });

  it('PUT 403 khi không phải Trưởng phòng', async () => {
    kpiRateService.set.mockRejectedValue(new ForbiddenError('Chỉ Trưởng phòng được đổi đơn giá'));
    const res = await rates.PUT(req('PUT', { from: '2026-12-01', rates: RATES }));
    expect(res.status).toBe(403);
    expect((await res.json()).error.message).toBe('Chỉ Trưởng phòng được đổi đơn giá');
  });

  it('PUT 200 { versions }', async () => {
    kpiRateService.set.mockResolvedValue([{ from: '2026-12-01' }]);
    const res = await rates.PUT(req('PUT', { from: '2026-12-01', rates: RATES }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ versions: [{ from: '2026-12-01' }] });
    expect(kpiRateService.set).toHaveBeenCalledWith(USER, { from: '2026-12-01', rates: RATES });
  });
});
