import { runningMonthPeriod, toVnDate, weekPeriod } from '@ts24-htkh/shared';
import type { Model } from './model';

export interface Figures { counts: Record<string, number>; kpiTotals: Record<string, number> }

export function sheetFigures(model: Model): Figures {
  const counts: Record<string, number> = {
    app_user: model.users.length, 'app_user:locked': model.users.filter((u) => u.status === 'locked').length,
    kpi_report: model.kpi.length, kpi_rate: model.rates.length, holiday: model.holidays.length,
    report_note_fields: model.notes.reduce((s, x) => s + Object.keys(x.fields).length, 0),
    ts24_ticket: model.tickets.length, audit_log: model.audit.length,
  };
  for (const role of ['head', 'manager', 'staff'] as const) counts[`app_user:${role}`] = model.users.filter((u) => u.role === role).length;

  const kpiTotals: Record<string, number> = {};
  for (const r of model.kpi) {
    const day = toVnDate(new Date(r.createdAt));
    const rate = model.rates.filter((x) => x.kenh === r.kenh && x.effectiveFrom <= day).sort((x, y) => (x.effectiveFrom < y.effectiveFrom ? 1 : -1))[0];
    const amount = rate?.amount ?? 0;
    for (const key of [`${r.email}|M|${runningMonthPeriod(day).start}`, `${r.email}|W|${weekPeriod(day).start}`]) {
      kpiTotals[key] = (kpiTotals[key] ?? 0) + amount;
    }
  }
  return { counts, kpiTotals };
}

export function diffFigures(sheet: Figures, db: Figures): { key: string; sheet: number; db: number }[] {
  const out: { key: string; sheet: number; db: number }[] = [];
  for (const group of ['counts', 'kpiTotals'] as const) {
    const keys = new Set([...Object.keys(sheet[group]), ...Object.keys(db[group])]);
    for (const key of keys) {
      const s = sheet[group][key] ?? 0;
      const d = db[group][key] ?? 0;
      if (s !== d) out.push({ key, sheet: s, db: d });
    }
  }
  return out;
}
