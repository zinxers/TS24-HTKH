import { describe, expect, it } from 'vitest';
import { HEADERS } from './model';
import { extractMst, mapTickets } from './tickets';

const H = [...HEADERS.TS24];
const row13 = ['16/12/2026 8:00:00', 'a@example.com', 'A', '101', 'TICKET/9', 'KH 0101234567-001', 'nd', 'Team A', 'PI Nhận thông tin', '', 'Hỗ trợ sử dụng', 'Đã đóng', '16/12/2026 9:00:00'];

describe('mapTickets', () => {
  it('dòng đời đầu 13 cột', () => {
    const { tickets, rejects } = mapTickets([H, row13]);
    expect(rejects).toEqual([]);
    expect(tickets[0]).toMatchObject({ email: 'a@example.com', odooId: 101, name: 'TICKET/9', kind: 'image', kenh: 'PI', status: 'closed', mst: '0101234567-001', closedAt: '2026-12-16T02:00:00.000Z' });
  });
  it('Email và kênh C', () => {
    const r = [...row13]; r[8] = ''; r[11] = 'Đã tạo'; r[12] = ''; r[13] = 'Email'; r[3] = '102';
    const { tickets } = mapTickets([H, r]);
    expect(tickets[0]).toMatchObject({ kind: 'email', kenh: 'C', status: 'created', closedAt: null });
  });
  it('reject trạng thái lạ, odooId trùng, loại lạ', () => {
    const a = [...row13]; a[11] = 'Lạ';
    const b = [...row13]; b[13] = 'X'; b[3] = '103';
    const { tickets, rejects } = mapTickets([H, row13, row13, a, b]);
    expect(tickets).toHaveLength(1);
    expect(rejects.map((x) => x.row)).toEqual([3, 4, 5]);
    expect(JSON.stringify(rejects)).not.toContain('example.com');
  });
  it('Odoo ID quá lớn so với int4 thì reject', () => {
    const r = [...row13]; r[3] = '2147483648';
    const ok = [...row13]; ok[3] = '2147483647';
    const { tickets, rejects } = mapTickets([H, r, ok]);
    expect(rejects).toEqual([{ tab: 'TICKET_TS24', row: 2, reason: 'Mã Odoo quá lớn' }]);
    expect(tickets).toHaveLength(1);
  });
  it('trạng thái Đã tạo mà có Thời điểm đóng thì closedAt null', () => {
    const r = [...row13]; r[11] = 'Đã tạo';
    const { tickets, rejects } = mapTickets([H, r]);
    expect(rejects).toEqual([]);
    expect(tickets[0]).toMatchObject({ status: 'created', closedAt: null });
  });
  it('Đã đóng mà thiếu Thời điểm đóng thì reject', () => {
    const r = [...row13]; r[12] = '';
    expect(mapTickets([H, r]).rejects).toEqual([{ tab: 'TICKET_TS24', row: 2, reason: 'Thiếu thời điểm đóng' }]);
  });
  it('tab thiếu', () => expect(mapTickets(undefined)).toEqual({ tickets: [], rejects: [] }));
});

describe('extractMst', () => {
  it('lấy MST đầu tiên', () => {
    expect(extractMst('KH 0101234567-001 và 0999999999')).toBe('0101234567-001');
    expect(extractMst('không có')).toBe('');
  });
});
