import { z } from 'zod';
import { MAX_WORK_TEXT, SCORE_KEYS, SCORE_LABEL, SCORE_MAX, type ScoreKey } from '../evaluation';

const scoreField = (key: ScoreKey) => {
  const msg = `Điểm ${SCORE_LABEL[key]} từ 0 đến ${SCORE_MAX[key]}, nhiều nhất một chữ số lẻ`;
  return z
    .number({ error: msg })
    .min(0, msg)
    .max(SCORE_MAX[key], msg)
    .refine((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9, msg)
    .nullable();
};

const scoresSchema = z.object(
  Object.fromEntries(SCORE_KEYS.map((k) => [k, scoreField(k)])) as Record<ScoreKey, ReturnType<typeof scoreField>>,
);

const MSG_VERSION = 'Phiên bản không hợp lệ';
const MSG_WORK = `Phần công việc tối đa ${MAX_WORK_TEXT.toLocaleString('vi-VN')} ký tự`;

const rowSchema = z.object({
  userId: z.uuid(),
  version: z.number({ error: MSG_VERSION }).int(MSG_VERSION).min(1, MSG_VERSION).nullable(),
  scores: scoresSchema,
  surplus: z.boolean(),
  excluded: z.boolean(),
  work: z.string().max(MAX_WORK_TEXT, MSG_WORK),
});

export const evaluationSaveSchema = z.object({
  rows: z
    .array(rowSchema)
    .min(1, 'Không có gì để lưu')
    .max(100)
    .refine((rows) => new Set(rows.map((r) => r.userId)).size === rows.length, 'Một người chỉ được có một dòng'),
});
export const evaluationSubmitSchema = z.object({ teamId: z.uuid() });
export const evaluationPersonSchema = z.object({ userId: z.uuid() });
export const evaluationApproveSchema = z.object({
  version: z.number({ error: MSG_VERSION }).int(MSG_VERSION).min(0, MSG_VERSION),
});

export type EvaluationSaveInput = z.infer<typeof evaluationSaveSchema>;
