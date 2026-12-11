// @vitest-environment node
import { TS24_IMAGE_MAX_B64 } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieStore = { get: () => ({ name: 'c', value: 'token' }), set: () => {} };
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

const authService = { authenticate: vi.fn() };
const ts24TicketService = { lookup: vi.fn(), create: vi.fn(), close: vi.fn(), mine: vi.fn(), info: vi.fn() };
const ts24TemplateService = { options: vi.fn() };
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService, ts24TicketService, ts24TemplateService }),
}));

const { AuthError, Ts24UnknownError } = await import('@ts24-htkh/core');
const lookup = await import('./ts24/partners/lookup/route');
const tickets = await import('./ts24/tickets/route');
const close = await import('./ts24/tickets/close/route');
const options = await import('./ts24/options/route');
const mine = await import('./ts24/tickets/mine/route');
const info = await import('./ts24/tickets/info/route');

const USER = { id: 'u', email: 'u@example.com', fullName: 'U', role: 'staff', teamId: null };
const req = (body: unknown) =>
  new Request('http://localhost/api/v1/ts24/x', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const pick = { id: 1, name: 'A' };
const ticket = (base64 = 'QUJD') => ({
  kind: 'image', autoClose: false, partnerId: 5, mst: '0101234567', kenhCode: 'C', title: 't', noiDung: 'n', logNote: '',
  ticketType: pick, tag: pick, team: pick, teamHead: null, user: null, subject: null,
  category: null, subCategory: null, draft: { kenh1: 'a', kenh2: 'b', phanLoai: '', count: 2 },
  image: { name: 'a.png', mimeType: 'image/png', base64 },
});

beforeEach(() => {
  vi.resetAllMocks();
  authService.authenticate.mockResolvedValue(USER);
});

describe('ts24 ticket routes', () => {
  it('401 khi chưa đăng nhập web', async () => {
    authService.authenticate.mockRejectedValue(new AuthError('Chưa đăng nhập'));
    expect((await lookup.POST(req({ msts: ['1'] }))).status).toBe(401);
    expect((await tickets.POST(req(ticket()))).status).toBe(401);
    expect((await close.POST(req({ ids: [1] }))).status).toBe(401);
    expect(ts24TicketService.lookup).not.toHaveBeenCalled();
  });

  it('lookup: 201 MST → 400 tiếng Việt; hợp lệ trả { items }', async () => {
    const res = await lookup.POST(req({ msts: Array.from({ length: 201 }, (_, i) => String(i + 1)) }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe('Tối đa 200 MST mỗi lần');
    ts24TicketService.lookup.mockResolvedValue({ items: [] });
    expect(await (await lookup.POST(req({ msts: ['1'] }))).json()).toEqual({ items: [] });
    expect(ts24TicketService.lookup).toHaveBeenCalledWith(USER, ['1']);
  });

  it('tickets: base64 sai hoặc quá lớn → 400 tiếng Việt', async () => {
    for (const [b, msg] of [['@@@', 'Ảnh không hợp lệ'], ['A'.repeat(TS24_IMAGE_MAX_B64 + 1), 'Ảnh quá lớn']] as const) {
      const res = await tickets.POST(req(ticket(b)));
      expect(res.status).toBe(400);
      expect((await res.json()).error.message).toBe(msg);
    }
    expect(ts24TicketService.create).not.toHaveBeenCalled();
  });

  it('tickets: thành công trả { odooId, name, warning }', async () => {
    ts24TicketService.create.mockResolvedValue({ odooId: 9, name: 'TICKET/9', warning: '' });
    const res = await tickets.POST(req(ticket()));
    expect(await res.json()).toEqual({ odooId: 9, name: 'TICKET/9', warning: '' });
  });

  it('TS24_UNKNOWN → 502 mã TS24_UNKNOWN', async () => {
    ts24TicketService.create.mockRejectedValue(new Ts24UnknownError());
    const res = await tickets.POST(req(ticket()));
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe('TS24_UNKNOWN');
  });

  it('options/mine/info: query sai → 400, hợp lệ gọi service', async () => {
    const get = (p: string) => new Request(`http://localhost/api/v1/ts24/${p}`);
    expect((await options.GET(get('options?field=bad'))).status).toBe(400);
    expect((await options.GET(get('options'))).status).toBe(400);
    ts24TemplateService.options.mockResolvedValue({ items: [], truncated: false });
    expect((await options.GET(get('options?field=team'))).status).toBe(200);
    expect(ts24TemplateService.options).toHaveBeenCalledWith(USER, 'team');
    expect((await mine.GET(get('tickets/mine?sync=2'))).status).toBe(400);
    ts24TicketService.mine.mockResolvedValue({ items: [], synced: [] });
    await mine.GET(get('tickets/mine?sync=1'));
    await mine.GET(get('tickets/mine'));
    expect(ts24TicketService.mine.mock.calls.map((c) => c[1])).toEqual([{ sync: true }, { sync: false }]);
    expect((await info.GET(get('tickets/info?ref=abc'))).status).toBe(400);
    ts24TicketService.info.mockResolvedValue({});
    expect(await (await info.GET(get('tickets/info?ref=ticket/12'))).json()).toEqual({ info: {} });
    expect(ts24TicketService.info).toHaveBeenCalledWith(USER, 'TICKET/12');
  });

  it('close: ids rỗng → 400; hợp lệ trả { closed, names }', async () => {
    expect((await close.POST(req({ ids: [] }))).status).toBe(400);
    const big = await close.POST(req({ ids: Array(51).fill(1) }));
    expect((await big.json()).error.message).toBe('Tối đa 50 ticket mỗi lần');
    ts24TicketService.close.mockResolvedValue({ closed: [1], names: { 1: 'T/1' } });
    expect(await (await close.POST(req({ ids: [1] }))).json()).toEqual({ closed: [1], names: { 1: 'T/1' } });
  });
});
