import { describe, expect, it } from 'vitest';
import {
  evaluationApproveSchema,
  evaluationPersonSchema,
  evaluationSaveSchema,
  evaluationSubmitSchema,
} from './evaluation';

const U = '00000000-0000-4000-8000-000000000001';
const scores = { csat: 14.5, qa: 20, sla: 0, solved: null, reopen: 10, tagging: 10, notes: 10, discipline: 5 };
const row = (patch: object = {}) => ({
  userId: U,
  version: null,
  scores,
  surplus: false,
  excluded: false,
  work: '',
  ...patch,
});
const ok = (rows: unknown[]) => evaluationSaveSchema.safeParse({ rows }).success;

describe('evaluationSaveSchema', () => {
  it('nhận điểm lẻ, điểm null, version null hoặc từ 1', () => {
    expect(ok([row()])).toBe(true);
    expect(ok([row({ version: 1, work: 'a'.repeat(5000) })])).toBe(true);
  });
  it.each([
    ['vượt mức', row({ scores: { ...scores, csat: 20.1 } })],
    ['kỷ luật vượt mức', row({ scores: { ...scores, discipline: 5.5 } })],
    ['âm', row({ scores: { ...scores, csat: -1 } })],
    ['hai chữ số lẻ', row({ scores: { ...scores, csat: 1.25 } })],
    ['thiếu cột điểm', row({ scores: { csat: 1 } })],
    ['công việc quá dài', row({ work: 'a'.repeat(5001) })],
    ['version 0', row({ version: 0 })],
  ])('từ chối %s', (_, r) => expect(ok([r])).toBe(false));
  it('từ chối danh sách rỗng và người trùng', () => {
    expect(ok([])).toBe(false);
    expect(ok([row(), row()])).toBe(false);
  });
});

it('gửi, thêm người, duyệt', () => {
  expect(evaluationSubmitSchema.safeParse({ teamId: U }).success).toBe(true);
  expect(evaluationSubmitSchema.safeParse({ teamId: 'x' }).success).toBe(false);
  expect(evaluationPersonSchema.safeParse({ userId: U }).success).toBe(true);
  expect(evaluationApproveSchema.safeParse({ version: 0 }).success).toBe(true);
  expect(evaluationApproveSchema.safeParse({ version: -1 }).success).toBe(false);
});
