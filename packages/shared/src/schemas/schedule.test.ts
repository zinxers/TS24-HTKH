import { describe, expect, it } from 'vitest';
import {
  scheduleDraftPutSchema,
  scheduleFileQuerySchema,
  schedulePlanSchema,
  yearMonthSchema,
} from './schedule';

const person = (weeks: unknown[]) => ({
  userId: '00000000-0000-4000-8000-000000000001',
  name: 'Nhân Viên 1A',
  role: 'staff',
  teamId: null,
  teamName: null,
  weeks,
});
const plan = (people: unknown[]) => ({
  month: '2026-12',
  weeks: ['2026-12-04', '2026-12-11'],
  people,
});
const ok = { sat: true, pm: 0 };
const off = { sat: false, pm: null };

describe('schedulePlanSchema', () => {
  it('nhận kế hoạch hợp lệ', () => {
    expect(schedulePlanSchema.safeParse(plan([person([ok, off])])).success).toBe(true);
  });
  it('từ chối pm = 4', () => {
    expect(schedulePlanSchema.safeParse(plan([person([{ sat: true, pm: 4 }, off])])).success).toBe(
      false,
    );
  });
  it('từ chối người có số tuần khác kế hoạch', () => {
    expect(schedulePlanSchema.safeParse(plan([person([ok])])).success).toBe(false);
  });
});

describe('yearMonthSchema', () => {
  it('từ chối tháng 13 với thông báo tiếng Việt', () => {
    const r = yearMonthSchema.safeParse('2026-13');
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Tháng không hợp lệ');
    expect(yearMonthSchema.safeParse('2026-12').success).toBe(true);
  });
});

describe('scheduleDraftPutSchema / scheduleFileQuerySchema', () => {
  it('version phải ≥ 1', () => {
    expect(
      scheduleDraftPutSchema.safeParse({ plan: plan([person([ok, off])]), version: 0 }).success,
    ).toBe(false);
    expect(
      scheduleDraftPutSchema.safeParse({ plan: plan([person([ok, off])]), version: 1 }).success,
    ).toBe(true);
  });
  it('file mặc định bản công bố', () => {
    expect(scheduleFileQuerySchema.parse({})).toEqual({ version: 'published' });
    expect(scheduleFileQuerySchema.safeParse({ version: 'x' }).success).toBe(false);
  });
});
