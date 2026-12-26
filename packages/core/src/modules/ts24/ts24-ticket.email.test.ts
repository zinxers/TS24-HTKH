import { TS24_NAME_ONLY_MSG, type CurrentUser } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenError, ValidationError } from '../../errors';
import type { TemplateStore } from '../reports/template-store';
import { Ts24TicketService } from './ts24-ticket.service';

const sheet = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('@ts24-htkh/xlsx-report', async (orig) => {
  const actual = await orig<typeof import('@ts24-htkh/xlsx-report')>();
  return { readFirstSheet: (b: Uint8Array) => (sheet.read.getMockImplementation() ? sheet.read(b) : actual.readFirstSheet(b)) };
});

const actor: CurrentUser = {
  id: '00000000-0000-4000-8000-000000000001', email: 'nv@example.com', fullName: 'NV', role: 'staff', teamId: 't1', avatarKey: null,
};
const HEAD = ['MST', 'Email', 'Tiêu đề', 'Nội dung'];
const bytes = new Uint8Array([1, 2, 3]);
type Cand = { id: number; name: string; vat: string | false; email: string | false; is_company: boolean; parent_id: [number, string] | false };
const co: Cand = { id: 1, name: 'Cty A', vat: '0301', email: 'info@a.vn', is_company: true, parent_id: false };
const nva: Cand = { id: 2, name: 'Nguyễn A', vat: '0301', email: 'A@a.vn; b@a.vn', is_company: false, parent_id: [1, 'Cty A'] };

/** `byVat` trả cho truy vấn `vat in`, `byName` cho `name ilike`. */
function setup(byVat: Cand[], byName: Cand[] = [], sent: { mst: string; title: string }[] = []) {
  const recentEmails = vi.fn<(userId: string, since: Date) => Promise<typeof sent>>(async () => sent);
  const load = vi.fn(async () => new Uint8Array([9]));
  const callKw = vi.fn(async (_sid: string, _m: string, _k: string, args: unknown[][][]) =>
    (args[0]![0]![1] === 'in' ? byVat : byName) as Cand[]);
  const svc = new Ts24TicketService({
    session: { withSession: (_a: unknown, fn: (s: string) => unknown) => fn('sid') } as never,
    odoo: () => ({ callKw }) as never, tickets: { recentEmails } as never, templates: { load } as unknown as TemplateStore, audit: {} as never,
  });
  return { svc, callKw, load, recentEmails };
}

beforeEach(() => sheet.read.mockReset());

describe('Ts24TicketService.readEmailExcel', () => {
  it('tài khoản không có ts24.use bị chặn trước khi đọc file', async () => {
    const t = setup([]);
    const nobody = { ...actor, id: '' };
    await expect(t.svc.readEmailExcel(nobody, bytes)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(t.svc.excelEmailTemplate(nobody)).rejects.toBeInstanceOf(ForbiddenError);
    expect(sheet.read).not.toHaveBeenCalled();
    expect(t.callKw).not.toHaveBeenCalled();
  });

  it('mẫu: đúng tên file và khóa', async () => {
    const t = setup([]);
    expect(await t.svc.excelEmailTemplate(actor)).toEqual({ fileName: 'TS24-email-mau.xlsx', bytes: new Uint8Array([9]) });
    expect(t.load).toHaveBeenCalledWith('ts24-email-mau');
  });

  it('file hỏng, không có dòng', async () => {
    await expect(setup([]).svc.readEmailExcel(actor, bytes)).rejects.toEqual(
      new ValidationError('Không đọc được file Excel, vui lòng kiểm tra lại'),
    );
    sheet.read.mockReturnValue([HEAD]);
    await expect(setup([]).svc.readEmailExcel(actor, bytes)).rejects.toEqual(new ValidationError('File không có dòng dữ liệu'));
  });

  it('có liên hệ khớp email (khác hoa/thường, nhiều email): dùng lại, không tạo mới', async () => {
    sheet.read.mockReturnValue([HEAD, ['0301', 'a@A.vn', 'T', 'N']]);
    const { rows } = await setup([nva, co]).svc.readEmailExcel(actor, bytes);
    expect(rows[0]).toMatchObject({ contact: 'Nguyễn A', newContact: false, lookupError: '', company: { name: 'Cty A', vat: '0301' } });
  });

  it('khớp MST nhưng chưa có liên hệ: sẽ tạo mới', async () => {
    sheet.read.mockReturnValue([HEAD, ['0301', 'moi@a.vn', 'T', 'N']]);
    const { rows } = await setup([nva, co]).svc.readEmailExcel(actor, bytes);
    expect(rows[0]).toMatchObject({ contact: null, newContact: true, lookupError: '', company: { name: 'Cty A', vat: '0301' } });
  });

  it('dòng có MST và tiêu đề của ticket email tạo trong 7 ngày: cảnh báo có thể đã gửi', async () => {
    sheet.read.mockReturnValue([HEAD, ['0301', 'a@a.vn', 'T', 'N'], ['0301', 'a@a.vn', 'T khác', 'N'], ['0302', 'sai', 'T', 'N']]);
    const t = setup([nva, co], [], [{ mst: '0301', title: 'T' }, { mst: '0302', title: 'T' }]);
    const { rows } = await t.svc.readEmailExcel(actor, bytes);
    expect(rows.map((r) => r.maybeSent)).toEqual([true, undefined, undefined]);
    const [userId, since] = t.recentEmails.mock.calls[0]!;
    expect(userId).toBe(actor.id);
    expect(Math.round((Date.now() - since.getTime()) / 86_400_000)).toBe(7);
  });

  it('chỉ khớp theo tên và không có liên hệ khớp: báo lỗi', async () => {
    sheet.read.mockReturnValue([HEAD, ['0301', 'moi@a.vn', 'T', 'N']]);
    const { rows } = await setup([], [{ ...co, vat: '9999' }]).svc.readEmailExcel(actor, bytes);
    expect(rows[0]).toMatchObject({ newContact: false, lookupError: TS24_NAME_ONLY_MSG });
  });

  it('không có khách; dòng lỗi không tra; mỗi MST tra một lần', async () => {
    sheet.read.mockReturnValue([HEAD, ['0301', 'a@a.vn', 'T', 'N'], ['0301', 'b@a.vn', 'T', 'N'], ['0302', 'sai', 'T', 'N']]);
    const t = setup([]);
    const { rows } = await t.svc.readEmailExcel(actor, bytes);
    expect(rows.map((r) => r.lookupError)).toEqual([
      'Không tìm thấy khách hàng có MST 0301', 'Không tìm thấy khách hàng có MST 0301', '',
    ]);
    expect(rows[2]!.error).toBe('Email không đúng định dạng');
    expect(t.callKw).toHaveBeenCalledTimes(2); // vat in + name ilike cho đúng một MST
  });
});
