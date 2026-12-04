// Kế hoạch lịch làm việc năm trình CEO (spec docs/superpowers/specs/2026-12-04-ke-hoach-nam-design.md, mục 3).
// Hàm thuần, không dùng `Date`. Ngày nghỉ bù dùng lại luật OFF chiều của lịch tháng.
import { type IsoDate, addDays } from '../date';
import type { Holiday } from '../holiday';
import type { HolidayRange } from '../schemas/holiday';
import { scheduleWeeks } from '../schedule-weeks';
import { isPeak, peakLabel } from './peak';
import { allowedDays, isSpecial } from './pm-assign';
import { scheduleDay, type ScheduleDay } from './plan';

/** Một dòng mục II, cột A–F. */
export interface YearPlanRow {
  month: string;
  peak: string;
  offer: string;
  staff: string;
  lead: string;
  note: string;
}

const pad = (n: number): string => String(n).padStart(2, '0');
const dd = (d: IsoDate): string => d.slice(8, 10);
const mm = (d: IsoDate): string => d.slice(5, 7);
const ddmm = (d: IsoDate): string => `${dd(d)}/${mm(d)}`;
const full = (d: IsoDate): string => `${ddmm(d)}/${d.slice(0, 4)}`;

/** Thứ Hai tuần đầu tháng 1 → thứ Bảy tuần cuối tháng 12. */
export function yearPlanRange(year: number): HolidayRange {
  const jan = scheduleWeeks(`${year}-01`);
  const dec = scheduleWeeks(`${year}-12`);
  return { from: addDays(jan[0]!, -4), to: addDays(dec[dec.length - 1]!, 1) };
}

/** `a–b` rút gọn phần chung của hai đầu. */
function span(a: IsoDate, b: IsoDate): string {
  if (a === b) return full(b);
  if (a.slice(0, 4) !== b.slice(0, 4)) return `${full(a)}–${full(b)}`;
  if (mm(a) !== mm(b)) return `${ddmm(a)}–${full(b)}`;
  return `${dd(a)}–${full(b)}`;
}

/** `16, 17 hoặc 18/02`; khác tháng `30/03 hoặc 01/04`. */
function dayList(days: IsoDate[]): string {
  const sameMonth = days.every((d) => mm(d) === mm(days[0]!));
  const parts = days.map((d) => (sameMonth ? dd(d) : ddmm(d)));
  if (sameMonth) parts[parts.length - 1] += `/${mm(days[0]!)}`;
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} hoặc ${parts[parts.length - 1]}` : parts[0]!;
}

const GENERAL: Omit<YearPlanRow, 'month'> = {
  peak: 'Không có',
  offer: 'Chiều thứ Sáu liền trước ngày trực thứ Bảy.',
  staff: '50% nhân sự trực sáng thứ Bảy.',
  lead: 'TP/PP luân phiên; ít nhất 02 Quản lý/buổi.',
  note: 'Theo quy định chung.',
};

function specialRow(month: string, i: number, friday: IsoDate, names: Map<IsoDate, string>): YearPlanRow {
  const hol: ReadonlySet<IsoDate> = new Set(names.keys());
  const t6 = scheduleDay(friday, 3);
  let start = t6;
  for (let d = 2; d >= 0; d--) {
    const day = scheduleDay(friday, d as ScheduleDay);
    if (!isPeak(day) && !hol.has(day)) break;
    start = day;
  }
  const holidayName = names.get(t6);
  const reason = holidayName !== undefined ? `Nghỉ lễ: ${holidayName}` : peakLabel(t6)!;
  const days = allowedDays(friday, hol).map((d) => scheduleDay(friday, d));
  const offer = days.length
    ? `Nghỉ luân phiên chiều ${dayList(days)} (04 giờ/người).` +
      (days.some(isPeak) ? ' Ngày nghỉ bù trùng cao điểm, bố trí đủ người.' : '')
    : 'Nghỉ lễ, không nghỉ bù chiều.';
  const sat = scheduleDay(friday, 4);
  return {
    month,
    peak: `Tuần ${i + 1}: ${span(start, t6)} (${reason})`,
    offer,
    staff: hol.has(t6) ? '50% trực sáng thứ Bảy.' : 'Đủ nhân sự ngày cao điểm; 50% trực sáng thứ Bảy.',
    lead: 'TP/PP nghỉ bù không trùng nhau; ít nhất 02 Quản lý/buổi.',
    note: 'Đề xuất điều chỉnh.' + (hol.has(sat) ? ` T7 ${ddmm(sat)} trùng lễ.` : ''),
  };
}

/** Các dòng mục II: mỗi tuần đặc biệt một dòng; tháng không có tuần đặc biệt một dòng quy định chung. */
export function yearPlanRows(year: number, holidays: Holiday[]): YearPlanRow[] {
  const names = new Map(holidays.map((h) => [h.day, h.name]));
  const hol: ReadonlySet<IsoDate> = new Set(names.keys());
  const out: YearPlanRow[] = [];
  for (let m = 1; m <= 12; m++) {
    const month = pad(m);
    const before = out.length;
    scheduleWeeks(`${year}-${month}`).forEach((friday, i) => {
      if (isSpecial(friday, hol)) out.push(specialRow(month, i, friday, names));
    });
    if (out.length === before) out.push({ month, ...GENERAL });
  }
  return out;
}
