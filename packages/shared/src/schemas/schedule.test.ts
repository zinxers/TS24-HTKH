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
  it('nhận 200 người, tên 100 ký tự', () => {
    const p = { ...person([ok, off]), name: 'a'.repeat(100) };
    expect(schedulePlanSchema.safeParse(plan(Array(200).fill(p))).success).toBe(true);
  });
  it('từ chối 201 người', () => {
    expect(schedulePlanSchema.safeParse(plan(Array(201).fill(person([ok, off])))).success).toBe(
      false,
    );
  });
  it('từ chối tên 101 ký tự', () => {
    const p = { ...person([ok, off]), name: 'a'.repeat(101) };
    expect(schedulePlanSchema.safeParse(plan([p])).success).toBe(false);
  });
  it('từ chối tên team 101 ký tự', () => {
    const p = { ...person([ok, off]), teamName: 'a'.repeat(101) };
    expect(schedulePlanSchema.safeParse(plan([p])).success).toBe(false);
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
