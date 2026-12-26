import type { EvaluationSaveInput, EvaluationView, YearMonth } from '@ts24-htkh/shared';
import { downloadXlsx, postJson, putJson, request } from './api-request';

const call = async (month: YearMonth, path = '', init?: RequestInit) =>
  (await request<{ evaluation: EvaluationView }>(`/evaluations/${month}${path}`, init)).evaluation;

/** Nhóm `apiClient.evaluation`: đánh giá nhân viên hằng tháng. Mọi hàm trừ `file` trả bảng mới nhất. */
export const evaluationApi = {
  get: (month: YearMonth) => call(month),
  save: (month: YearMonth, rows: EvaluationSaveInput['rows']) => call(month, '/rows', putJson({ rows })),
  submit: (month: YearMonth, teamId: string) => call(month, '/submit', postJson({ teamId })),
  addPerson: (month: YearMonth, userId: string) => call(month, '/people', postJson({ userId })),
  approve: (month: YearMonth, version: number) => call(month, '/approve', postJson({ version })),
  file: (month: YearMonth) => downloadXlsx(`/api/v1/evaluations/${month}/file`, 'danh-gia-nhan-vien.xlsx'),
};
