// @vitest-environment node
import { TS24_EXCEL_MAX_BYTES } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieStore = { get: () => ({ name: 'c', value: 'token' }), set: () => {} };
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

const authService = { authenticate: vi.fn() };
const ts24TicketService = { readExcel: vi.fn(), excelTemplate: vi.fn() };
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService, ts24TicketService }),
}));

const { AuthError } = await import('@ts24-htkh/core');
const ticket = await import('./ts24/excel/ticket/route');
const template = await import('./ts24/excel/ticket/template/route');

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const USER = { id: 'u', email: 'u@example.com', fullName: 'U', role: 'staff', teamId: null };
const post = (body: BodyInit, type = XLSX) =>
  new Request('http://localhost/api/v1/ts24/excel/ticket', {
    method: 'POST',
    headers: { 'content-type': type },
    body,
    duplex: 'half',
  } as RequestInit);

beforeEach(() => {
  vi.resetAllMocks();
  authService.authenticate.mockResolvedValue(USER);
});

describe('ts24 excel routes', () => {
  it.each<[string, () => Promise<Response>]>([
    ['POST', () => ticket.POST(post(new Uint8Array([1])))],
    ['GET template', () => template.GET()],
  ])('401 khi chưa đăng nhập: %s', async (_n, call) => {
    authService.authenticate.mockRejectedValue(new AuthError('Chưa đăng nhập'));
    expect((await call()).status).toBe(401);
    expect(ts24TicketService.readExcel).not.toHaveBeenCalled();
    expect(ts24TicketService.excelTemplate).not.toHaveBeenCalled();
  });

  it('sai Content-Type → 400, không gọi service', async () => {
    expect((await ticket.POST(post(new Uint8Array([1]), 'application/json'))).status).toBe(400);
    expect(ts24TicketService.readExcel).not.toHaveBeenCalled();
  });

  it('body quá 5 MB → 400 với thông báo file quá lớn', async () => {
    const res = await ticket.POST(post(new Uint8Array(TS24_EXCEL_MAX_BYTES + 1)));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe('File quá lớn (tối đa 5 MB)');
    expect(ts24TicketService.readExcel).not.toHaveBeenCalled();
  });

  it('lỗi đọc body không phải ValidationError thì không báo "File quá lớn"', async () => {
    const stream = new ReadableStream<Uint8Array>({
      pull() {
        throw new Error('mạng đứt');
      },
    });
    const res = await ticket.POST(post(stream as unknown as BodyInit));
    expect((await res.json()).error.message).not.toBe('File quá lớn (tối đa 5 MB)');
    expect(res.status).not.toBe(400);
  });

  it('hợp lệ → 200 { rows }, service nhận đúng byte', async () => {
    const rows = [{ row: 2 }];
    ts24TicketService.readExcel.mockResolvedValue({ rows });
    const bytes = new Uint8Array([1, 2, 3]);
    const res = await ticket.POST(post(bytes));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ rows });
    expect(ts24TicketService.readExcel).toHaveBeenCalledWith(USER, bytes);
  });

  it('GET template → file xlsx có filename*', async () => {
    ts24TicketService.excelTemplate.mockResolvedValue({ fileName: 'TS24-ticket-mau.xlsx', bytes: new Uint8Array([9]) });
    const res = await template.GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe(XLSX);
    expect(res.headers.get('content-disposition')).toContain("filename*=UTF-8''" + encodeURIComponent('TS24-ticket-mau.xlsx'));
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([9]));
  });
});
