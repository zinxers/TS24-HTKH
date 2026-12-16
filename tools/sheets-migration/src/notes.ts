import { DEPT_SCOPE, REPORT_FIELDS, reportPeriods, type IsoDate, type ReportType } from '@ts24-htkh/shared';
import { checkHeader, dataRows, normEmail, parseVnTimestamp, unquote } from './cells';
import { HEADERS, type NoteIn, type Reject } from './model';

const TYPES = Object.keys(REPORT_FIELDS) as ReportType[];
const DEPT_LABEL = 'Cả phòng';

export function mapReportNotes(matrix: string[][] | undefined, today: IsoDate): { notes: NoteIn[]; rejects: Reject[] } {
  const rejects: Reject[] = [];
  if (!matrix || matrix.length === 0) return { notes: [], rejects };
  checkHeader('BAO_CAO_TUAN', matrix[0] ?? [], HEADERS.WEEKLY);
  const groups = new Map<string, NoteIn>();
  for (const { row, cells } of dataRows(matrix)) {
    const c = (i: number) => (cells[i] ?? '').trim();
    const dept = c(0) === DEPT_LABEL;
    const key = c(1);
    const type = TYPES.find((t) => REPORT_FIELDS[t].summary.concat(REPORT_FIELDS[t].team).some((f) => f.key === key));
    const part = type && REPORT_FIELDS[type][dept ? 'summary' : 'team'].some((f) => f.key === key);
    const at = parseVnTimestamp(c(4));
    const reason = !c(0) ? 'Phạm vi trống'
      : !type ? 'Mục không thuộc báo cáo nào'
        : !part ? `Mục không thuộc phần ${dept ? DEPT_SCOPE : 'team'}`
          : !at ? 'Thời điểm không đọc được'
            : null;
    if (reason || !type || !at) { rejects.push({ tab: 'BAO_CAO_TUAN', row, reason: reason ?? '' }); continue; }
    const gk = `${type}|${dept ? '' : c(0)}`;
    let g = groups.get(gk);
    if (!g) {
      g = { reportType: type, periodStart: reportPeriods(type, today)[1]!.start, teamName: dept ? null : c(0), fields: {}, byEmail: '', byName: '', updatedAt: '', sheetFieldCount: 0 };
      groups.set(gk, g);
    }
    g.fields[key] = unquote(cells[2] ?? '');
    g.sheetFieldCount += 1;
    if (at >= g.updatedAt) {
      // Weekly.js lưu actor.name (họ tên); chứa '@' thì coi là email, còn lại là họ tên (Task 7 tra theo tên).
      const who = c(3);
      g.updatedAt = at;
      g.byEmail = who.includes('@') ? normEmail(who) : '';
      g.byName = who.includes('@') ? '' : who;
    }
  }
  return { notes: [...groups.values()], rejects };
}
