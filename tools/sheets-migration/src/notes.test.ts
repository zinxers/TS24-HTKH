import { describe, expect, it } from 'vitest';
import { reportPeriods, type IsoDate } from '@ts24-htkh/shared';
import { HEADERS } from './model';
import { mapReportNotes } from './notes';

const row = (scope: string, key: string, text: string, who = 'Nguyễn A', at = '01/12/2026 8:00:00') => [scope, key, text, who, at];
const TODAY = '2026-12-16' as IsoDate;

describe('mapReportNotes', () => {
  it('gom theo loại và phạm vi', () => {
    const { notes, rejects } = mapReportNotes([
      [...HEADERS.WEEKLY],
      row('Cả phòng', 'sla', "'=x", 'Nguyễn A', '01/12/2026 8:00:00'),
      row('Cả phòng', 'mttr', '2h', 'b@Example.com', '02/12/2026 8:00:00'),
      row('Team A', 'mrQuyTrinh', 'ok'),
      row('Cả phòng', 'slaTeam', 'sai phần'),
      row('Cả phòng', 'lạ', 'x'),
    ], TODAY);
    expect(notes).toHaveLength(2);
    const wr = notes.find((n) => n.reportType === 'WR')!;
    expect(wr).toMatchObject({ teamName: null, periodStart: reportPeriods('WR', TODAY)[1]!.start, fields: { sla: '=x', mttr: '2h' }, sheetFieldCount: 2, byEmail: 'b@example.com', byName: '', updatedAt: '2026-12-02T01:00:00.000Z' });
    expect(notes.find((n) => n.reportType === 'MR')).toMatchObject({ teamName: 'Team A', fields: { mrQuyTrinh: 'ok' }, byName: 'Nguyễn A', byEmail: '' });
    expect(rejects.map((r) => r.row)).toEqual([5, 6]);
  });
});

describe('mapReportNotes cùng mục nhiều dòng', () => {
  it('giá trị và người sửa cùng lấy theo thời điểm mới nhất, không theo thứ tự dòng', () => {
    const { notes } = mapReportNotes([
      [...HEADERS.WEEKLY],
      row('Cả phòng', 'sla', 'mới', 'Người Mới', '03/12/2026 8:00:00'),
      row('Cả phòng', 'sla', 'cũ', 'Người Cũ', '01/12/2026 8:00:00'),
    ], TODAY);
    expect(notes[0]).toMatchObject({ fields: { sla: 'mới' }, byName: 'Người Mới', byRow: 2, sheetFieldCount: 2 });
  });
});

describe('mapReportNotes phạm vi team', () => {
  it('team nhận cả mục tóm tắt; Cả phòng vẫn từ chối mục chỉ của team', () => {
    const { notes, rejects } = mapReportNotes([[...HEADERS.WEEKLY], row('Team A', 'sla', '95%'), row('Team A', 'slaTeam', '90%'), row('Cả phòng', 'slaTeam', 'x')], TODAY);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ reportType: 'WR', teamName: 'Team A', fields: { sla: '95%', slaTeam: '90%' } });
    expect(rejects.map((r) => r.row)).toEqual([4]);
  });
});
