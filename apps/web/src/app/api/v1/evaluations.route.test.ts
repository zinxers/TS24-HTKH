// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieStore = { get: () => ({ name: 'c', value: 'token' }), set: () => {} };
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

const authService = { authenticate: vi.fn() };
const evaluationService = {
  get: vi.fn(),
  save: vi.fn(),
  submit: vi.fn(),
  addPerson: vi.fn(),
  approve: vi.fn(),
  file: vi.fn(),
};
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService, evaluationService }),
}));

const { AuthError, ConflictError, ForbiddenError } = await import('@ts24-htkh/core');
const root = await import('./evaluations/[month]/route');
const rows = await import('./evaluations/[month]/rows/route');
const submit = await import('./evaluations/[month]/submit/route');
const people = await import('./evaluations/[month]/people/route');
const approve = await import('./evaluations/[month]/approve/route');
const file = await import('./evaluations/[month]/file/route');

const ID = '00000000-0000-4000-8000-000000000001';
const MANAGER = { id: 'm', email: 'm@example.com', fullName: 'M', role: 'manager', teamId: ID };
const VIEW = { month: '2026-12', version: 3 };
const ROW = {
  userId: ID,
  version: null,
  scores: { csat: 19.5, qa: 20, sla: null, solved: 8, reopen: 8, tagging: 9, notes: 8, discipline: 5 },
  surplus: false,
  excluded: false,
  work: '',
};

type Service = keyof typeof evaluationService;
type Handler = (r: Request, c: { params: Promise<{ month: string }> }) => Promise<Response>;
/** Tên hàm service, route, method, body, tham số service nhận sau (user, tháng). */
const ROUTES: [Service, Handler, string, unknown, unknown[]][] = [
  ['get', root.GET, 'GET', undefined, []],
  ['save', rows.PUT, 'PUT', { rows: [ROW] }, [{ rows: [ROW] }]],
  ['submit', submit.POST, 'POST', { teamId: ID }, [ID]],
  ['addPerson', people.POST, 'POST', { userId: ID }, [ID]],
  ['approve', approve.POST, 'POST', { version: 3 }, [3]],
  ['file', file.GET, 'GET', undefined, []],
];

const ctx = (month = '2026-12') => ({ params: Promise.resolve({ month }) });
const req = (method: string, body?: unknown) =>
  new Request('http://localhost/api/v1/evaluations/x', {
    method,
    ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  authService.authenticate.mockResolvedValue(MANAGER);
});

describe.each(ROUTES)('evaluations: %s', (fn, call, method, body, args) => {
  const service = evaluationService[fn];

  it('gọi đúng service và trả kết quả', async () => {
    service.mockResolvedValue(fn === 'file' ? { fileName: 'a.xlsx', bytes: new Uint8Array([1]) } : VIEW);
    const res = await call(req(method, body), ctx());
    expect(res.status).toBe(200);
    expect(service).toHaveBeenCalledExactlyOnceWith(MANAGER, '2026-12', ...args);
    if (fn !== 'file') expect(await res.json()).toEqual({ evaluation: VIEW });
  });

  it('chưa đăng nhập → 401; tháng sai → 400; không gọi service', async () => {
    const res = await call(req(method, body), ctx('2026-13'));
    expect(res.status).toBe(400);
    authService.authenticate.mockRejectedValue(new AuthError('Chưa đăng nhập'));
    expect((await call(req(method, body), ctx())).status).toBe(401);
    expect(service).not.toHaveBeenCalled();
  });

  it('không có quyền → 403; dữ liệu đã đổi → 409', async () => {
    service.mockRejectedValueOnce(new ForbiddenError('x'));
    expect((await call(req(method, body), ctx())).status).toBe(403);
    service.mockRejectedValueOnce(new ConflictError('x'));
    expect((await call(req(method, body), ctx())).status).toBe(409);
  });

  it.runIf(body !== undefined)('body sai → 400', async () => {
    expect((await call(req(method, {}), ctx())).status).toBe(400);
    expect(service).not.toHaveBeenCalled();
  });
});

it('điểm vượt mức hoặc hai chữ số lẻ → 400, thông báo tiếng Việt', async () => {
  for (const csat of [20.5, -1, 19.55]) {
    const res = await rows.PUT(req('PUT', { rows: [{ ...ROW, scores: { ...ROW.scores, csat } }] }), ctx());
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toContain('CSAT từ 0 đến 20');
  }
  expect(evaluationService.save).not.toHaveBeenCalled();
});

it('file: tên tiếng Việt kèm tên ASCII', async () => {
  evaluationService.file.mockResolvedValue({
    fileName: 'HTKH - Bảng đánh giá NV Tháng 12 2026.xlsx',
    bytes: new Uint8Array([1]),
  });
  const cd = (await file.GET(req('GET'), ctx())).headers.get('content-disposition');
  expect(cd).toContain('filename="danh-gia-nhan-vien-2026-12.xlsx"');
  expect(cd).toContain(`filename*=UTF-8''${encodeURIComponent('HTKH - Bảng đánh giá NV Tháng 12 2026.xlsx')}`);
});
