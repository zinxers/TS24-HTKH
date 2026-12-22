// @vitest-environment node
import { TS24_EXCEL_MAX_BYTES } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookieStore = { get: () => ({ name: 'c', value: 'token' }), set: () => {} };
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

const authService = { authenticate: vi.fn() };
const ts24TicketService = { readEmailExcel: vi.fn(), excelEmailTemplate: vi.fn(), createEmail: vi.fn() };
vi.mock('@ts24-htkh/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ts24-htkh/core')>()),
  getContainer: () => ({ authService, ts24TicketService }),
}));

const { AuthError } = await import('@ts24-htkh/core');
const excel = await import('./ts24/excel/email/route');
const template = await import('./ts24/excel/email/template/route');
const emails = await import('./ts24/emails/route');

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const USER = { id: 'u', email: 'u@example.com', fullName: 'U', role: 'staff', teamId: null };
const post = (body: BodyInit, type = XLSX) =>
  new Request('http://localhost/api/v1/ts24/excel/email', {
    method: 'POST',
    headers: { 'content-type': type },
    body,
    duplex: 'half',
  } as RequestInit);
const json = (body: unknown) =>
  new Request('http://localhost/api/v1/ts24/emails', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const P = (id: number) => ({ id, name: `n${id}` });
const input = {
  mst: '0301', email: 'a@a.vn', title: 'T', mailBody: 'B', ticketType: P(1), tag: P(2), team: P(3),
  teamHead: null, user: null, subject: null, category: null, subCategory: null,
  draft: { kenh1: '', kenh2: 'k2', phanLoai: 'p', count: 1 },
};

beforeEach(() => {
  vi.resetAllMocks();
  authService.authenticate.mockResolvedValue(USER);
});

describe('ts24 email routes', () => {
  it.each<[string, () => Promise<Response>]>([
    ['POST excel', () => excel.POST(post(new Uint8Array([1])))],
    ['GET template', () => template.GET()],
    ['POST emails', () => emails.POST(json(input))],
  ])('401 khi chưa đăng nhập: %s', async (_n, call) => {
    authService.authenticate.mockRejectedValue(new AuthError('Chưa đăng nhập'));
    expect((await call()).status).toBe(401);
    for (const f of Object.values(ts24TicketService)) expect(f).not.toHaveBeenCalled();
  });

  it('excel: sai Content-Type → 400, không gọi service', async () => {
    expect((await excel.POST(post(new Uint8Array([1]), 'application/json'))).status).toBe(400);
    expect(ts24TicketService.readEmailExcel).not.toHaveBeenCalled();
  });

  it('excel: body quá 4 MB → 400 "File quá lớn"', async () => {
    const res = await excel.POST(post(new Uint8Array(TS24_EXCEL_MAX_BYTES + 1)));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe('File quá lớn (tối đa 4 MB)');
    expect(ts24TicketService.readEmailExcel).not.toHaveBeenCalled();
  });

  it('excel: hợp lệ → 200 { rows }, service nhận đúng byte', async () => {
    ts24TicketService.readEmailExcel.mockResolvedValue({ rows: [{ row: 2 }] });
    const bytes = new Uint8Array([1, 2, 3]);
    const res = await excel.POST(post(bytes));
    expect(await res.json()).toEqual({ rows: [{ row: 2 }] });
    expect(ts24TicketService.readEmailExcel).toHaveBeenCalledWith(USER, bytes);
  });

  it('GET template → file xlsx có filename*', async () => {
    ts24TicketService.excelEmailTemplate.mockResolvedValue({ fileName: 'TS24-email-mau.xlsx', bytes: new Uint8Array([9]) });
    const res = await template.GET();
    expect(res.headers.get('content-type')).toBe(XLSX);
    expect(res.headers.get('content-disposition')).toContain("filename*=UTF-8''TS24-email-mau.xlsx");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([9]));
  });

  it('emails: body sai → 400 tiếng Việt, không gọi service', async () => {
    const res = await emails.POST(json({ ...input, email: 'a@b' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toContain('Email không đúng định dạng');
    expect(ts24TicketService.createEmail).not.toHaveBeenCalled();
  });

  it('emails: hợp lệ → gọi service với dữ liệu đã parse, trả kết quả', async () => {
    const out = { odooId: 1, name: 'T1', warning: '', closed: true, mailed: true, contactCreated: false };
    ts24TicketService.createEmail.mockResolvedValue(out);
    const res = await emails.POST(json({ ...input, email: ' a@a.vn ' }));
    expect(await res.json()).toEqual(out);
    expect(ts24TicketService.createEmail).toHaveBeenCalledWith(USER, input);
  });
});
