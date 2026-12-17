import type { IsoDate } from '@ts24-htkh/shared';
import { dataRows } from './cells';
import { mapAudit } from './audit';
import { mapKpi } from './kpi';
import { mapHolidays, mapRates } from './misc';
import { TAB, type Model, type Reject } from './model';
import { mapReportNotes } from './notes';
import { mapTickets } from './tickets';
import { mapUsers } from './users';

const NOT_IN_USER = 'Email không có trong tab USER';

export function buildModel(sheets: Record<string, string[][]>, today: IsoDate): Model {
  const userSheet = sheets[TAB.USER];
  const kpiSheet = sheets[TAB.KPI];
  if (!userSheet || !kpiSheet) throw new Error('Thiếu tab USER/KPI');

  const u = mapUsers(userSheet);
  const k = mapKpi(kpiSheet);
  const rt = mapRates(sheets[TAB.RATES]);
  const h = mapHolidays(sheets[TAB.HOLIDAYS]);
  const n = mapReportNotes(sheets[TAB.WEEKLY], today);
  const t = mapTickets(sheets[TAB.TS24]);
  const a = mapAudit(sheets[TAB.LOG]);
  const rejects: Reject[] = [u, k, rt, h, n, t, a].flatMap((r) => r.rejects);

  // Không sinh tài khoản giữ chỗ (người dùng quyết định 2026-12-17): email không có trong USER thì từ chối dòng,
  // trừ tài khoản đích của nhật ký và người đổi đơn giá (cùng cột nullable) thì để null.
  const users = u.users;
  const known = new Set(users.map((x) => x.email));
  const keep = <T extends { row: number }>(tab: string, rows: T[], email: (r: T) => string | null): T[] =>
    rows.filter((r) => {
      const e = email(r);
      if (e === null || known.has(e)) return true;
      rejects.push({ tab, row: r.row, reason: NOT_IN_USER });
      return false;
    });
  const kpi = keep(TAB.KPI, k.kpi, (r) => r.email);
  const tickets = keep(TAB.TS24, t.tickets, (r) => r.email);
  const holidays = keep(TAB.HOLIDAYS, h.holidays, (r) => r.byEmail);
  const audit = keep(TAB.LOG, a.audit, (r) => r.actorEmail);
  for (const x of audit) if (x.targetEmail && !known.has(x.targetEmail)) x.targetEmail = null;
  for (const r of rt.rates) if (r.byEmail && !known.has(r.byEmail)) r.byEmail = null;
  const notes = n.notes.filter((x) => {
    if (!x.byEmail || known.has(x.byEmail)) return true;
    rejects.push({ tab: TAB.WEEKLY, row: x.byRow, reason: NOT_IN_USER });
    return false;
  });

  // Ghi chú chỉ có họ tên người sửa (Weekly.js lưu tên): tra trong users, không thấy hoặc trùng tên thì từ chối.
  for (const note of notes) {
    if (note.byEmail) continue;
    const found = users.filter((x) => x.fullName === note.byName);
    if (note.byName && found.length === 1) note.byEmail = found[0]!.email;
    else rejects.push({ tab: TAB.WEEKLY, row: note.byRow, reason: `Không xác định được người sửa ghi chú ${note.reportType}${note.teamName ? ` của team ${note.teamName}` : ''}` });
  }

  const sheetRows = Object.fromEntries(Object.values(TAB).map((tab) => [tab, sheets[tab] ? dataRows(sheets[tab]).length : 0]));
  return { users, kpi, rates: rt.rates, holidays, notes, tickets, audit, rejects, sheetRows };
}
