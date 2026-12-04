// Kiểu dữ liệu lịch làm việc tháng (spec Mốc 10a mục 5). Không dùng `Date` ở đây (ESLint chặn).
import { type IsoDate, addDays } from '../date';
import type { Holiday } from '../holiday';
import type { YearMonth } from '../schedule-weeks';

/** Ngày OFF chiều: 0 = Thứ 3 … 3 = Thứ 6. */
export type PmDay = 0 | 1 | 2 | 3;
/** Ô hiển thị: 0 = Thứ 3 … 3 = Thứ 6, 4 = Thứ 7 (sáng). */
export type ScheduleDay = 0 | 1 | 2 | 3 | 4;
export type ScheduleRole = 'head' | 'manager' | 'staff';

export interface ScheduleWeek {
  sat: boolean;
  pm: PmDay | null;
}

export interface SchedulePerson {
  userId: string;
  name: string;
  role: ScheduleRole;
  teamId: string | null;
  teamName: string | null;
  weeks: ScheduleWeek[];
}

export interface SchedulePlan {
  month: YearMonth;
  /** Thứ Sáu của từng tuần. */
  weeks: IsoDate[];
  people: SchedulePerson[];
}

/** `changed`: đã công bố nhưng nháp khác bản công bố. */
export type ScheduleStatus = 'none' | 'draft' | 'published' | 'changed';

export const isManager = (p: { role: ScheduleRole }): boolean => p.role !== 'staff';

export const scheduleDay = (friday: IsoDate, d: ScheduleDay): IsoDate => addDays(friday, d - 3);

/** Chữ trong ô. `holiday`: ngày đó là lễ; chỉ T3–T6 ghi "Nghỉ lễ", T7 trùng lễ giữ như thường. */
export function cellText(
  w: ScheduleWeek,
  d: ScheduleDay,
  holiday = false,
): 'Làm việc' | 'OFF CHIỀU' | 'OFF' | 'Nghỉ lễ' {
  if (holiday && d < 4) return 'Nghỉ lễ';
  if (d === 4) return w.sat ? 'Làm việc' : 'OFF';
  return w.pm === d ? 'OFF CHIỀU' : 'Làm việc';
}

/** Lịch một tháng trả cho client; `draft`, `version` chỉ có với Trưởng phòng. */
export interface ScheduleView {
  month: YearMonth;
  status: ScheduleStatus;
  published: SchedulePlan | null;
  draft?: SchedulePlan;
  version?: number;
  /** Chỉ Trưởng phòng, tháng chưa có lịch: true khi chưa có tháng nào (tháng tạo đầu tiên). */
  firstMonth?: boolean;
  /** Chỉ Trưởng phòng, tháng đã có lịch: true khi tháng liền trước đã có lịch (bật Tính lại từ tháng trước). */
  hasPrev?: boolean;
  publishedAt: string | null;
  publishedByName: string | null;
  /** Ngày lễ từ thứ Hai tuần đầu đến thứ Bảy tuần cuối của tháng (đọc bảng holiday mỗi lần xem). */
  holidays: Holiday[];
}
