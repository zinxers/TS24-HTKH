import { z } from 'zod';
import { type IsoDate, daysBetween, isIsoDate } from '../date';
import { MAX_RANGE_DAYS } from '../kpi';

const MSG_ORDER = 'Đến ngày phải sau hoặc bằng Từ ngày';
const MAX_HOLIDAY_DAYS = 31;

const holidayDate = z.custom<IsoDate>(
  (v) => typeof v === 'string' && isIsoDate(v) && v >= '2000-01-01',
  'Ngày nghỉ không hợp lệ',
);

export const holidayAddSchema = z
  .object({
    from: holidayDate,
    to: holidayDate.optional(),
    name: z
      .string()
      .transform((s) => s.trim().replace(/\s+/g, ' '))
      .pipe(
        z.string().min(1, 'Vui lòng nhập tên ngày nghỉ').max(100, 'Tên ngày nghỉ tối đa 100 ký tự'),
      ),
  })
  .refine((v) => !v.to || v.from <= v.to, { message: MSG_ORDER, path: ['to'] })
  .refine((v) => !v.to || daysBetween(v.from, v.to) < MAX_HOLIDAY_DAYS, {
    message: `Mỗi đợt nghỉ tối đa ${MAX_HOLIDAY_DAYS} ngày`,
    path: ['to'],
  });
export type HolidayAdd = z.infer<typeof holidayAddSchema>;

export const holidayRangeSchema = z
  .object({ from: holidayDate, to: holidayDate })
  .refine((v) => v.from <= v.to, { message: MSG_ORDER, path: ['to'] })
  .refine((v) => daysBetween(v.from, v.to) < MAX_RANGE_DAYS, {
    message: `Khoảng ngày tối đa ${MAX_RANGE_DAYS} ngày`,
    path: ['to'],
  });
export type HolidayRange = z.infer<typeof holidayRangeSchema>;
