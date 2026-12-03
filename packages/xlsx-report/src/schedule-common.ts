import {
  addDays,
  isPeak,
  scheduleDay,
  type Holiday,
  type IsoDate,
  type PmDay,
  type ScheduleDay,
  type SchedulePlan,
  type YearMonth,
} from '@ts24-htkh/shared';
import { colName } from './sheet-builder';

export interface ScheduleWorkbookData {
  plan: SchedulePlan;
  /** T7 tuần cuối tháng trước theo userId; người không có trong tháng trước thì không có khóa. */
  prevLastSat: Record<string, boolean>;
  /** Vd 'T7 T11 (28/11)'; null khi không có tháng trước. */
  prevLastSatLabel: string | null;
  /** Ngày OFF chiều dự kiến trước bước xử lý cao điểm, `[người][tuần]`. */
  planned: (PmDay | null)[][];
  /** Ngày lễ trong khoảng các tuần của tháng; ô T3–T6 ghi "Nghỉ lễ". */
  holidays: Holiday[];
}

export const DAYS: ScheduleDay[] = [0, 1, 2, 3, 4];
export const ym = (month: YearMonth) => ({ y: month.slice(0, 4), m: Number(month.slice(5, 7)) });
export const ddmm = (d: IsoDate): string => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const weekRange = (friday: IsoDate, sep = ' - '): string =>
  `${ddmm(addDays(friday, -4))}${sep}${ddmm(addDays(friday, 1))}`;
/** Các ngày T3–T6 cao điểm của tuần. */
export const peakWeekdays = (friday: IsoDate): ScheduleDay[] =>
  DAYS.slice(0, 4).filter((d) => isPeak(scheduleDay(friday, d)));
export const dayCol = (w: number, d: number): string => colName(4 + 5 * w + d);

export const scheduleSheetName = (month: YearMonth): string =>
  `Lịch T${ym(month).m}.${ym(month).y}`;
export const scheduleFileName = (month: YearMonth): string =>
  `Lich-lam-viec-T${ym(month).m}.${ym(month).y}.xlsx`;
