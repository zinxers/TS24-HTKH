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

describe('buildModel', () => {
  it('KPI của email lạ thêm giữ chỗ khóa; đếm dòng', () => {
    const r = kpiRow('15/12/2026 10:00:00', 'abcdefgh-1'); r[1] = 'old@example.com'; r[4] = '';
    const m = buildModel(sheets([r]), '2026-12-16' as IsoDate);
    expect(m.users.find((u) => u.email === 'old@example.com')).toMatchObject({ placeholder: true, status: 'locked', teamName: null });
    expect(m.sheetRows.KPI).toBe(1);
    expect(m.sheetRows.NHAT_KY).toBe(0);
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
