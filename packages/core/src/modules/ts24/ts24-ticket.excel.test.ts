import type { CurrentUser } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenError, ValidationError } from '../../errors';
import type { TemplateStore } from '../reports/template-store';
import { Ts24TicketService } from './ts24-ticket.service';

const sheet = vi.hoisted(() => ({ read: vi.fn() }));
// Không có giả lập thì dùng bản thật (file hỏng).
vi.mock('@ts24-htkh/xlsx-report', async (orig) => {
  const actual = await orig<typeof import('@ts24-htkh/xlsx-report')>();
  return { readFirstSheet: (b: Uint8Array) => (sheet.read.getMockImplementation() ? sheet.read(b) : actual.readFirstSheet(b)) };
});

const actor: CurrentUser = {
  id: '00000000-0000-4000-8000-000000000001', email: 'nv@example.com', fullName: 'NV', role: 'staff', teamId: 't1', avatarKey: null,
};
const HEAD = ['MST', 'Kênh', 'Nội dung'];
const bytes = new Uint8Array([1, 2, 3]);

function setup() {
  const load = vi.fn(async () => new Uint8Array([9, 9]));
  const svc = new Ts24TicketService({
    session: {} as never, odoo: () => { throw new Error('odoo'); }, tickets: {} as never,
    templates: { load } as unknown as TemplateStore, audit: {} as never,
  });
  const lookup = vi.fn();
  svc.lookup = lookup;
  return { svc, lookup, load };
}

beforeEach(() => sheet.read.mockReset());

describe('Ts24TicketService.readExcel', () => {
  it('tài khoản không có ts24.use bị chặn, không đọc file', async () => {
    const t = setup();
    const nobody = { ...actor, id: '' };
    await expect(t.svc.readExcel(nobody, bytes)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(t.svc.excelTemplate(nobody)).rejects.toBeInstanceOf(ForbiddenError);
    expect(sheet.read).not.toHaveBeenCalled();
    expect(t.load).not.toHaveBeenCalled();
    expect(t.lookup).not.toHaveBeenCalled();
  });

  it('file hỏng', async () => {
    const e = await setup().svc.readExcel(actor, bytes).catch((x) => x);
    expect(e).toEqual(
      new ValidationError('Không đọc được file Excel, vui lòng kiểm tra lại'),
    );
  });

  it('quá 300 dòng và không có dòng dữ liệu', async () => {
    sheet.read.mockReturnValue([HEAD, ...Array.from({ length: 301 }, () => ['1', 'C', 'x'])]);
    await expect(setup().svc.readExcel(actor, bytes)).rejects.toEqual(new ValidationError('Tối đa 300 dòng mỗi file'));
    sheet.read.mockReturnValue([HEAD]);
    await expect(setup().svc.readExcel(actor, bytes)).rejects.toEqual(new ValidationError('File không có dòng dữ liệu'));
  });

  it('tra khách một lần cho MST hợp lệ không trùng', async () => {
    sheet.read.mockReturnValue([
      HEAD, ['111', 'C', 'a'], ['111', 'PI', 'b'], ['222', 'C', 'c'], ['333', 'X', 'd'], ['444', 'C', 'e'],
    ]);
    const t = setup();
    t.lookup.mockResolvedValue({
      items: [
        { mst: '111', partner: { id: 5, name: 'A', vat: '111', email: '' }, candidates: [], error: '' },
        { mst: '222', partner: null, candidates: [], error: 'Không tìm thấy khách hàng có MST 222' },
        { mst: '444', partner: null, candidates: [], error: '' },
      ],
    });
    const { rows } = await t.svc.readExcel(actor, bytes);
    expect(t.lookup).toHaveBeenCalledTimes(1);
    expect(t.lookup).toHaveBeenCalledWith(actor, ['111', '222', '444']);
    expect(rows.map((r) => [r.partner, r.lookupError])).toEqual([
      [{ id: 5, name: 'A' }, ''],
      [{ id: 5, name: 'A' }, ''],
      [null, 'Không tìm thấy khách hàng có MST 222'],
      [null, ''],
      [null, 'Không tìm thấy khách hàng có MST 444'],
    ]);
  });

  it('chuyển nguyên danh sách khách trùng MST vào dòng; dòng lỗi thì rỗng', async () => {
    sheet.read.mockReturnValue([HEAD, ['111', 'C', 'a'], ['222', 'C', 'b'], ['111', 'X', 'c']]);
    const t = setup();
    const candidates = [{ id: 4, name: 'A', vat: '111', email: 'a@x.vn' }, { id: 5, name: 'B', vat: '111', email: '' }];
    t.lookup.mockResolvedValue({
      items: [
        { mst: '111', partner: candidates[1], candidates, error: '' },
        { mst: '222', partner: null, candidates: [], error: 'Không tìm thấy khách hàng có MST 222' },
      ],
    });
    const { rows } = await t.svc.readExcel(actor, bytes);
    expect(rows.map((r) => [r.partner, r.candidates])).toEqual([[{ id: 5, name: 'B' }, candidates], [null, []], [null, []]]);
  });

  it('không có MST hợp lệ thì không gọi TS24', async () => {
    sheet.read.mockReturnValue([HEAD, ['', 'C', 'a']]);
    const t = setup();
    const { rows } = await t.svc.readExcel(actor, bytes);
    expect(t.lookup).not.toHaveBeenCalled();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ partner: null, lookupError: '' });
  });
});

describe('Ts24TicketService.excelTemplate', () => {
  it('trả bytes của mẫu', async () => {
    const t = setup();
    expect(await t.svc.excelTemplate(actor)).toEqual({ fileName: 'TS24-ticket-mau.xlsx', bytes: new Uint8Array([9, 9]) });
    expect(t.load).toHaveBeenCalledWith('ts24-ticket-mau');
  });
});
