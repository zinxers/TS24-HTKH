import type { IsoDate } from '@ts24-htkh/shared';
import { dataRows } from './cells';
import { mapAudit } from './audit';
import { mapKpi } from './kpi';
import { mapHolidays, mapRates } from './misc';
import { TAB, type Model, type Reject } from './model';
import { mapReportNotes } from './notes';
import { mapTickets } from './tickets';
import { addPlaceholders, mapUsers } from './users';

type Seen = { email: string; fullName: string; teamName: string | null; at: string };

export function buildModel(sheets: Record<string, string[][]>, today: IsoDate, firstTeam: string): Model {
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

  // Email chỉ xuất hiện ở tab khác (không có tài khoản): at '' để dòng KPI mới nhất thắng.
  const other = (email: string | null | undefined): Seen[] => (email ? [{ email, fullName: '', teamName: null, at: '' }] : []);
  const seen: Seen[] = [
    ...k.kpi.map((r) => ({ email: r.email, fullName: r.fullName, teamName: r.teamName, at: r.createdAt })),
    ...rt.rates.flatMap((r) => other(r.byEmail)),
    ...h.holidays.flatMap((r) => other(r.byEmail)),
    ...n.notes.flatMap((r) => other(r.byEmail)),
    ...t.tickets.flatMap((r) => other(r.email)),
    ...a.audit.flatMap((r) => [...other(r.actorEmail), ...other(r.targetEmail)]),
  ];
  const users = addPlaceholders(u.users, seen.map((s) => ({ ...s, fullName: s.fullName.trim() || s.email })), firstTeam);

  // Ghi chú chỉ có họ tên người sửa (Weekly.js lưu tên): tra trong users, không thấy hoặc trùng tên thì từ chối.
  for (const note of n.notes) {
    if (note.byEmail) continue;
    const found = users.filter((x) => x.fullName === note.byName);
    if (note.byName && found.length === 1) note.byEmail = found[0]!.email;
    else rejects.push({ tab: TAB.WEEKLY, row: 0, reason: `Không xác định được người sửa ghi chú ${note.reportType}${note.teamName ? ` của team ${note.teamName}` : ''}` });
  }

  const sheetRows = Object.fromEntries(Object.values(TAB).map((tab) => [tab, sheets[tab] ? dataRows(sheets[tab]).length : 0]));
  return { users, kpi: k.kpi, rates: rt.rates, holidays: h.holidays, notes: n.notes, tickets: t.tickets, audit: a.audit, rejects, sheetRows };
}
