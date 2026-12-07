import { z } from 'zod';
import { isoDateField } from './kpi';

const MSG = {
  month: 'Tháng không hợp lệ',
  plan: 'Dữ liệu lịch không hợp lệ',
  weeks: 'Số tuần của mỗi người phải bằng số tuần của tháng',
  version: 'Phiên bản không hợp lệ',
  fileVersion: 'Bản lịch không hợp lệ',
};

export const yearMonthSchema = z
  .string({ error: MSG.month })
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, MSG.month);

const scheduleWeekSchema = z.object({
  sat: z.boolean(),
  pm: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).nullable(),
});

const schedulePersonSchema = z.object({
  userId: z.uuid(),
  name: z.string().min(1).max(100),
  role: z.enum(['head', 'manager', 'staff']),
  teamId: z.uuid().nullable(),
  teamName: z.string().max(100).nullable(),
  weeks: z.array(scheduleWeekSchema),
});

export const schedulePlanSchema = z
  .object(
    {
      month: yearMonthSchema,
      weeks: z.array(isoDateField).min(1).max(5),
      people: z.array(schedulePersonSchema).max(200),
    },
    { error: MSG.plan },
  )
  .superRefine((p, ctx) => {
    p.people.forEach((person, i) => {
      if (person.weeks.length !== p.weeks.length)
        ctx.addIssue({ code: 'custom', message: MSG.weeks, path: ['people', i, 'weeks'] });
    });
  });

const version = z.number({ error: MSG.version }).int(MSG.version).min(1, MSG.version);

export const scheduleDraftPutSchema = z.object({ plan: schedulePlanSchema, version });
export const scheduleVersionSchema = z.object({ version });
export const scheduleFileQuerySchema = z.object({
  version: z.enum(['published', 'draft'], { error: MSG.fileVersion }).default('published'),
});

/** Năm của kế hoạch năm, từ đường dẫn: `2026`–`2100`. */
export const yearSchema = z
  .string({ error: 'Năm không hợp lệ' })
  .regex(/^\d{4}$/, 'Năm không hợp lệ')
  .transform(Number)
  .refine((y) => y >= 2026 && y <= 2100, 'Năm không hợp lệ');
