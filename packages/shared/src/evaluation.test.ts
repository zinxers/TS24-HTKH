import { describe, expect, it } from 'vitest';
import { isoDate } from './date';
import {
  SCORE_GROUPS,
  SCORE_KEYS,
  SCORE_MAX,
  type Scores,
  averageScores,
  EMPTY_SCORES,
  gradeOf,
  isComplete,
  isEvaluationMonthOpen,
  latestEndedMonth,
  parseScore,
  sumScores,
} from './evaluation';

const S = (v: number[]): Scores => Object.fromEntries(SCORE_KEYS.map((k, i) => [k, v[i]!])) as Scores;

describe('luật điểm đánh giá nhân viên', () => {
  it('điểm tối đa cộng đủ 100, khớp từng nhóm', () => {
    expect(sumScores(SCORE_MAX)).toBe(100);
    for (const g of SCORE_GROUPS) expect(sumScores(SCORE_MAX, g.keys)).toBe(g.max);
  });
  it('cộng nhóm và tổng', () => {
    const s = S([16, 16, 14, 8, 8, 9, 8, 5]);
    expect(SCORE_GROUPS.map((g) => sumScores(s, g.keys))).toEqual([32, 30, 22]);
    expect(sumScores(s)).toBe(84);
  });
  it('ô trống tính 0', () => {
    expect(sumScores({ ...EMPTY_SCORES, csat: 14.5 })).toBe(14.5);
  });
  it('điểm lẻ cộng đúng 85 là A', () => {
    const s = S([19.9, 18.1, 14.7, 9.3, 8, 7, 7.9, 0.1]);
    expect(sumScores(s)).toBe(85);
    expect(gradeOf(sumScores(s), false)).toBe('A');
  });
  it.each([
    [85, false, 'A'],
    [85, true, 'A'],
    [84.9, false, 'B'],
    [84.9, true, 'C'],
    [70, false, 'B'],
    [70, true, 'C'],
    [69.9, true, 'D'],
  ] as const)('gradeOf(%s, %s) = %s', (t, c, g) => expect(gradeOf(t, c)).toBe(g));
  it('đủ điểm khi không còn ô trống; 0 là điểm', () => {
    expect(isComplete(S([0, 0, 0, 0, 0, 0, 0, 0]))).toBe(true);
    expect(isComplete({ ...S([1, 1, 1, 1, 1, 1, 1, 1]), notes: null })).toBe(false);
  });
  it('trung bình không làm tròn; rỗng là null', () => {
    expect(averageScores([S([15, 17, 13, 8, 7, 9, 9, 4]), S([16, 16, 14, 8, 8, 9, 8, 5])])!.csat).toBe(15.5);
    expect(averageScores([])).toBeNull();
  });
  it('trung bình bỏ ô trống như AVERAGE của Excel', () => {
    const avg = averageScores([{ ...EMPTY_SCORES, csat: 10 }, EMPTY_SCORES])!;
    expect(avg.csat).toBe(10);
    expect(avg.qa).toBeNull();
  });
  it('tổng của trung bình không bị làm tròn lên loại A', () => {
    // ba người, trung bình 84,96…: làm tròn một chữ số lẻ sẽ ra 85
    const avg = averageScores([
      S([20, 20, 15, 10, 10, 5, 5, 0]),
      S([20, 20, 15, 10, 10, 5, 5, 0]),
      S([20, 20, 15, 10, 10, 5, 4.9, 0]),
    ])!;
    expect(sumScores(avg)).toBeCloseTo(84.966667, 5);
    expect(gradeOf(sumScores(avg), false)).toBe('B');
  });
  it.each([
    ['', null],
    [' ', null],
    ['14,5', 14.5],
    ['14.5', 14.5],
    ['0', 0],
    ['20', 20],
    ['20,1', 'invalid'],
    ['-1', 'invalid'],
    ['1,25', 'invalid'],
    ['abc', 'invalid'],
    ['1e1', 'invalid'],
  ] as const)('parseScore(%s)', (t, v) => expect(parseScore(t, 20)).toBe(v));
  it('tháng mặc định và tháng mở được', () => {
    expect(latestEndedMonth(isoDate('2026-12-15'))).toBe('2026-11');
    expect(latestEndedMonth(isoDate('2026-12-16'))).toBe('2026-12');
    expect(latestEndedMonth(isoDate('2026-12-26'))).toBe('2026-12');
    expect(isEvaluationMonthOpen('2027-01', isoDate('2026-12-26'))).toBe(true);
    expect(isEvaluationMonthOpen('2027-01', isoDate('2026-12-15'))).toBe(false);
  });
});
