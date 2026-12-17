import { describe, expect, it } from 'vitest';
import { buildModel } from './build';
import { diffFigures, sheetFigures } from './reconcile';
import { HEADERS } from './model';
import type { IsoDate } from '@ts24-htkh/shared';

const kpiRow = (ts: string, id: string) => [ts, 'A@example.com', 'A', 'TICKET/1', 'Team A', 'Chăm sóc KH', 'Hỗ trợ sử dụng', 'x', id];
const sheets = (kpi: string[][]) => ({
  USER: [[...HEADERS.USER], ['a@example.com', 'Trưởng phòng', 'A', '', 'pw', 'Hoạt động', '0']],
  KPI: [[...HEADERS.KPI], ...kpi],
});

describe('sheetFigures', () => {
  it('chia kỳ tháng ở nửa đêm 15/16', () => {
    const m = buildModel(sheets([kpiRow('15/12/2026 23:59:59', 'abcdefgh-1'), kpiRow('16/12/2026 0:00:01', 'abcdefgh-2')]), '2026-12-16' as IsoDate);
    expect(m.rejects).toEqual([]);
    const f = sheetFigures(m);
    expect(f.kpiTotals['a@example.com|M|2026-11-16']).toBe(5000);
    expect(f.kpiTotals['a@example.com|M|2026-12-16']).toBe(5000);
    expect(f.kpiTotals['a@example.com|W|2026-12-11']).toBe(10000);
  });
});

describe('sheetFigures (số dòng và kỳ)', () => {
  const NOW = '2026-12-16' as IsoDate;
  const user = (email: string, role: string, status: string) => [email, role, email, role === 'Trưởng phòng' ? '' : 'Team A', '', status, '0'];
  it('đếm theo vai trò và trạng thái', () => {
    const m = buildModel({
      USER: [[...HEADERS.USER], user('a@example.com', 'Trưởng phòng', 'Hoạt động'), user('m@example.com', 'Quản lý', 'Hoạt động'), user('s@example.com', 'Nhân Viên', 'Khóa'), user('t@example.com', 'Nhân Viên', 'Hoạt động')],
      KPI: [[...HEADERS.KPI]],
    }, NOW);
    expect(m.rejects).toEqual([]);
    expect(sheetFigures(m).counts).toMatchObject({ app_user: 4, 'app_user:locked': 1, 'app_user:head': 1, 'app_user:manager': 1, 'app_user:staff': 2, kpi_report: 0, kpi_rate: 11 });
  });
  it('đơn giá Sheet đến sau ghi đè mặc định; đơn giá bắt đầu sau ngày dòng KPI thì không áp', () => {
    const line = (d: string, v: string) => [d, ...HEADERS.RATES.slice(1, 12).map(() => v), '', '01/09/2026 8:00:00'];
    const m = buildModel({
      ...sheets([kpiRow('10/12/2026 10:00:00', 'abcdefgh-1')]),
      DON_GIA: [[...HEADERS.RATES], line('2026-12-01', '700'), line('2026-12-20', '900')],
    }, NOW);
    expect(m.rejects).toEqual([]);
    // 10/12 thuộc kỳ tháng 16/11-15/12: dùng 700 (từ 01/12), không phải 5000 mặc định hay 900 (từ 20/12).
    expect(sheetFigures(m).kpiTotals['a@example.com|M|2026-11-16']).toBe(700);
  });
});

describe('buildModel', () => {
  const NOW = '2026-12-16' as IsoDate;
  it('KPI của email không có trong USER: reject nêu dòng Sheet, không sinh tài khoản', () => {
    const r = kpiRow('15/12/2026 10:00:00', 'abcdefgh-1'); r[1] = 'old@example.com';
    const m = buildModel(sheets([r]), NOW);
    expect(m.users.map((u) => u.email)).toEqual(['a@example.com']);
    expect(m.kpi).toEqual([]);
    expect(m.rejects).toEqual([{ tab: 'KPI', row: 2, reason: 'Email không có trong tab USER' }]);
    expect(m.sheetRows.KPI).toBe(1);
    expect(m.sheetRows.NHAT_KY).toBe(0);
  });
  it('NHẬT KÝ: tài khoản đích không có trong USER thì targetEmail null, giữ chi tiết; người thực hiện lạ thì reject', () => {
    const log = (actor: string, target: string) => ['16/12/2026 8:00:00', actor, 'Xóa tài khoản', target, 'ct'];
    const m = buildModel({ ...sheets([]), NHAT_KY: [[...HEADERS.LOG], log('a@example.com', 'old@example.com'), log('old@example.com', 'a@example.com')] }, NOW);
    expect(m.audit).toHaveLength(1);
    expect(m.audit[0]).toMatchObject({ actorEmail: 'a@example.com', targetEmail: null, detail: { thaoTac: 'Xóa tài khoản', taiKhoan: 'old@example.com', chiTiet: 'ct' } });
    expect(m.rejects).toEqual([{ tab: 'NHAT_KY', row: 3, reason: 'Email không có trong tab USER' }]);
  });
  it('TICKET_TS24, NGAY_NGHI, BAO_CAO_TUAN: email lạ thì reject đúng dòng; DON_GIA: người đổi lạ thì byEmail null', () => {
    const tk = ['16/12/2026 8:00:00', 'old@example.com', 'X', '101', 'MA', 'tt', 'nd', '', 'C', '', '', 'Đã tạo', '', 'Ticket', ''];
    const hol = ['2026-09-02', 'Lễ', 'old@example.com', '01/09/2026 8:00:00'];
    const note = ['Cả phòng', 'sla', 'x', 'old@example.com', '01/12/2026 8:00:00'];
    const rate = ['2026-09-16', ...HEADERS.RATES.slice(1, 12).map(() => '700'), 'old@example.com', '01/09/2026 8:00:00'];
    const m = buildModel({ ...sheets([]), TICKET_TS24: [[...HEADERS.TS24], tk], NGAY_NGHI: [[...HEADERS.HOLIDAYS], hol], BAO_CAO_TUAN: [[...HEADERS.WEEKLY], note], DON_GIA: [[...HEADERS.RATES], rate] }, NOW);
    expect(m.rejects.map((r) => `${r.tab}:${r.row}`).sort()).toEqual(['BAO_CAO_TUAN:2', 'NGAY_NGHI:2', 'TICKET_TS24:2']);
    expect(m.rejects.every((r) => r.reason === 'Email không có trong tab USER')).toBe(true);
    expect(m.rates.filter((r) => r.effectiveFrom === '2026-09-16').every((r) => r.byEmail === null)).toBe(true);
    expect(m.rates).toHaveLength(22);
  });
  it('thiếu tab KPI thì ném lỗi', () => {
    expect(() => buildModel({ USER: sheets([]).USER }, '2026-12-16' as IsoDate)).toThrow('Thiếu tab USER/KPI');
  });
  const withNote = (who: string, users: string[][]) => ({
    ...sheets([]),
    USER: [...sheets([]).USER, ...users],
    BAO_CAO_TUAN: [[...HEADERS.WEEKLY], ['Cả phòng', 'sla', 'x', who, '01/12/2026 8:00:00']],
  });
  const staff = (email: string, name: string) => [email, 'Nhân Viên', name, 'Team A', '', 'Hoạt động', '0'];
  it('người sửa ghi chú: họ tên duy nhất thì lấy email người đó', () => {
    const m = buildModel(withNote('Trần B', [staff('b@example.com', 'Trần B')]), '2026-12-16' as IsoDate);
    expect(m.rejects).toEqual([]);
    expect(m.notes[0]).toMatchObject({ byEmail: 'b@example.com', byName: 'Trần B' });
  });
  it('người sửa ghi chú: họ tên khác dạng Unicode (NFD) vẫn khớp', () => {
    const m = buildModel(withNote('Tra\u0302\u0300n B', [staff('b@example.com', 'Trần B')]), '2026-12-16' as IsoDate);
    expect(m.rejects).toEqual([]);
  });
  it('người sửa ghi chú: họ tên không có thì từ chối, nêu đúng dòng Sheet', () => {
    const m = buildModel(withNote('Không Ai', [staff('b@example.com', 'Trần B')]), '2026-12-16' as IsoDate);
    expect(m.rejects).toEqual([{ tab: 'BAO_CAO_TUAN', row: 2, reason: 'Không xác định được người sửa ghi chú WR' }]);
  });
  it('người sửa ghi chú: họ tên trùng hai tài khoản thì từ chối', () => {
    const m = buildModel(withNote('Trần B', [staff('b@example.com', 'Trần B'), staff('c@example.com', 'Trần B')]), '2026-12-16' as IsoDate);
    expect(m.rejects).toEqual([{ tab: 'BAO_CAO_TUAN', row: 2, reason: 'Không xác định được người sửa ghi chú WR' }]);
  });
  it('ghi chú chỉ có họ tên không tra được thì reject', () => {
    const s = { ...sheets([]), BAO_CAO_TUAN: [[...HEADERS.WEEKLY], ['Cả phòng', ...(['x'] as string[])]] };
    // mục lạ -> reject từ mapReportNotes; chỉ cần có reject được gom
    expect(buildModel(s, '2026-12-16' as IsoDate).rejects.length).toBeGreaterThan(0);
  });
});

describe('diffFigures', () => {
  it('chỉ trả khóa lệch', () => {
    expect(diffFigures({ counts: { a: 1 }, kpiTotals: {} }, { counts: { a: 1, b: 2 }, kpiTotals: {} })).toEqual([{ key: 'b', sheet: 0, db: 2 }]);
  });
});
