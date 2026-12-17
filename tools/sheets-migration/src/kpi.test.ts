import { describe, expect, it } from 'vitest';
import { mapKpi } from './kpi';
import { HEADERS } from './model';

const sheet = (...rows: string[][]) => [[...HEADERS.KPI], ...rows];
const ok = ['16/12/2026 0:00:01', ' A@Example.com', 'Nguyễn A', 'TICKET/123', 'Team A', 'Chat Hoàn Thành', 'Hỗ trợ sử dụng', 'Nội dung', 'abcdefgh-1'];
const with_ = (i: number, v: string) => ok.map((c, j) => (j === i ? v : c));

describe('mapKpi', () => {
  it('đổi dòng hợp lệ', () => {
    const r = mapKpi(sheet(ok));
    expect(r.rejects).toEqual([]);
    expect(r.kpi[0]).toMatchObject({ email: 'a@example.com', createdAt: '2026-12-15T17:00:01.000Z', ticket: 'TICKET/123', teamName: 'Team A', rowId: 'abcdefgh-1' });
  });
  it('họ tên chuẩn hóa NFC và cắt khoảng trắng', () => {
    expect(mapKpi(sheet(with_(2, ' Nguye\u0302\u0303n A '))).kpi[0]!.fullName).toBe('Nguyễn A');
  });
  it('team trống thành null', () => {
    expect(mapKpi(sheet(with_(4, ''))).kpi[0]!.teamName).toBeNull();
  });
  it.each([
    ['Ticket', with_(3, '123')],
    ['Kênh', with_(5, 'Lạ')],
    ['nội dung', with_(7, '')],
    ['Timestamp', with_(0, 'abc')],
    ['Email', with_(1, '  ')],
  ])('từ chối %s', (word, row) => {
    const r = mapKpi(sheet(row));
    expect(r.kpi).toEqual([]);
    expect(r.rejects[0]).toMatchObject({ tab: 'KPI', row: 2 });
    expect(r.rejects[0]!.reason.toLowerCase()).toContain(word.toLowerCase());
  });
  it('Row ID trùng: từ chối dòng sau', () => {
    const r = mapKpi(sheet(ok, ok));
    expect(r.kpi).toHaveLength(1);
    expect(r.rejects).toMatchObject([{ row: 3 }]);
  });
});
