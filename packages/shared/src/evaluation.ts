// Đánh giá nhân viên hằng tháng: luật điểm và các kiểu dùng chung cho server, giao diện, file Excel.
import type { Role } from './auth';
import type { IsoDate } from './date';
import { monthPeriod, runningMonthPeriod } from './period';
import type { YearMonth } from './schedule-weeks';

export const SCORE_KEYS = ['csat', 'qa', 'sla', 'solved', 'reopen', 'tagging', 'notes', 'discipline'] as const;
export type ScoreKey = (typeof SCORE_KEYS)[number];
export type Scores = Record<ScoreKey, number | null>;

export const SCORE_MAX: Record<ScoreKey, number> = {
  csat: 20,
  qa: 20,
  sla: 15,
  solved: 10,
  reopen: 10,
  tagging: 10,
  notes: 10,
  discipline: 5,
};

export const SCORE_LABEL: Record<ScoreKey, string> = {
  csat: 'CSAT',
  qa: 'QA Audit',
  sla: 'SLA',
  solved: 'Solved',
  reopen: 'Re-open',
  tagging: 'Chuẩn hóa',
  notes: 'Ghi chú',
  discipline: 'Kỷ luật',
};

export const SCORE_GROUPS: readonly { label: string; max: number; keys: readonly ScoreKey[] }[] = [
  { label: 'Chất lượng hỗ trợ', max: 40, keys: ['csat', 'qa'] },
  { label: 'Năng suất, tiến độ', max: 35, keys: ['sla', 'solved', 'reopen'] },
  { label: 'Ticket, quy trình', max: 25, keys: ['tagging', 'notes', 'discipline'] },
];

const scoresOf = (f: (k: ScoreKey) => number | null): Scores =>
  Object.fromEntries(SCORE_KEYS.map((k) => [k, f(k)])) as Scores;

export const EMPTY_SCORES: Scores = scoresOf(() => null);
export const MAX_WORK_TEXT = 5000;

export type Grade = 'A' | 'B' | 'C' | 'D';

/** Ô trống tính 0. Chỉ khử sai số số thực (1e-6), không làm tròn: điểm trung bình có nhiều chữ số lẻ. */
export function sumScores(s: Scores, keys: readonly ScoreKey[] = SCORE_KEYS): number {
  return Math.round(keys.reduce((t, k) => t + (s[k] ?? 0), 0) * 1e6) / 1e6;
}

/** Loại C (dư công suất) cùng khung điểm với B, do người chấm chọn. */
export function gradeOf(total: number, surplus: boolean): Grade {
  if (total >= 85) return 'A';
  if (total >= 70) return surplus ? 'C' : 'B';
  return 'D';
}

export const isComplete = (s: Scores): boolean => SCORE_KEYS.every((k) => s[k] !== null);

/** Trung bình từng cột, bỏ ô trống như AVERAGE của Excel; không làm tròn. Không có ai thì null. */
export function averageScores(list: readonly Scores[]): Scores | null {
  if (!list.length) return null;
  return scoresOf((k) => {
    const v = list.flatMap((s) => s[k] ?? []);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  });
}

/** Chữ người dùng gõ → điểm: nhận dấu `,` và `.`, nhiều nhất một chữ số lẻ. */
export function parseScore(text: string, max: number): number | null | 'invalid' {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d+([.,]\d)?$/.test(t)) return 'invalid';
  const v = Number(t.replace(',', '.'));
  return v <= max ? v : 'invalid';
}

const monthOf = (d: IsoDate): YearMonth => d.slice(0, 7);

/** Tháng TS24 vừa kết thúc: tháng mặc định của trang. */
export const latestEndedMonth = (today: IsoDate): YearMonth =>
  monthOf(monthPeriod(runningMonthPeriod(today).end, -1).end);

/** Mở được tới tháng TS24 đang chạy. */
export const isEvaluationMonthOpen = (month: YearMonth, today: IsoDate): boolean =>
  month <= monthOf(runningMonthPeriod(today).end);

export interface EvaluationRow {
  userId: string;
  employeeCode: string | null;
  fullName: string;
  role: Role;
  scores: Scores;
  surplus: boolean;
  excluded: boolean;
  work: string;
  /** null = chưa có dòng trong DB. */
  version: number | null;
}

export interface EvaluationTeam {
  id: string;
  name: string;
  submitted: { byName: string; at: string } | null;
  /** Theo người đang xem. */
  editable: boolean;
  rows: EvaluationRow[];
}

export type EvaluationStatus = 'scoring' | 'ready' | 'approved' | 'changed';

export interface EvaluationView {
  month: YearMonth;
  status: EvaluationStatus;
  /** 0 = tháng chưa có dòng. */
  version: number;
  teams: EvaluationTeam[];
  /** Phó Trưởng phòng: null. */
  head: EvaluationRow | null;
  /** Người Trưởng phòng thêm được vào team đã gửi. Phó Trưởng phòng: []. */
  candidates: { userId: string; fullName: string; teamId: string; teamName: string }[];
  approvedAt: string | null;
  approvedByName: string | null;
}

export type ApprovedRow = Omit<EvaluationRow, 'version'>;

/** Ảnh chụp bản đã duyệt; `teams` gồm cả người không đánh giá. */
export interface ApprovedEvaluation {
  month: YearMonth;
  head: ApprovedRow;
  teams: { id: string; name: string; rows: ApprovedRow[] }[];
}
