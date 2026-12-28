import { act, renderHook } from '@testing-library/react';
import type { EvaluationRow, EvaluationView } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { headView, managerView, row, S, SENT, team } from './evaluation.fixtures';
import { fillRows, hasInput, previousFill } from './previous-month';
import { type Patch, scoreText, useEvaluationDraft } from './useEvaluationDraft';

const FRESH = { scores: S(), version: null };
const NO_SCORE = { scores: S(), work: 'Chữ cũ' };
const FULL_TEXT = { csat: '16', qa: '16', sla: '14', solved: '8', reopen: '8', tagging: '9', notes: '8', discipline: '5' };

const draftOf = (view: EvaluationView, edits: [string, Patch][] = []) => {
  const { result } = renderHook(() => useEvaluationDraft(view));
  act(() => edits.forEach(([id, patch]) => result.current.edit(id, patch)));
  return result.current;
};
/** Team Thuế của Quản Lý Một: chính mình và An. */
const thue = (m: Partial<EvaluationRow> = {}, a: Partial<EvaluationRow> = {}) =>
  managerView({ teams: [team('t1', 'Thuế', [row('m', 'Quản Lý Một', 'manager', m), row('a', 'An', 'staff', a)])] });
/** Cả phòng: t1 đã gửi, t2 (Bình) chưa gửi và chưa chấm. */
const halfSent = (over: Partial<EvaluationView> = {}) =>
  headView({
    status: 'scoring',
    teams: [headView().teams[0]!, team('t2', 'Hóa đơn', [row('b', 'Bình', 'staff', FRESH)])],
    ...over,
  });

it('scoreText: trống khi chưa có điểm, dấu phẩy khi có số lẻ', () => {
  expect([scoreText(null), scoreText(0), scoreText(14.5)]).toEqual(['', '0', '14,5']);
});

describe('fillRows', () => {
  it('Quản lý chưa gửi: cả team mình', () => {
    expect(fillRows(managerView()).map((r) => r.userId)).toEqual(['m', 'a']);
  });
  it('tháng đã duyệt: không có ai', () => {
    expect(fillRows(managerView({ approvedAt: SENT.at }))).toEqual([]);
  });
  it('team không sửa được: không có ai', () => {
    expect(fillRows(managerView({ teams: [{ ...managerView().teams[0]!, editable: false }] }))).toEqual([]);
  });
  it('Trưởng phòng: chỉ team chưa gửi, không có dòng của mình', () => {
    expect(fillRows(headView())).toEqual([]);
    expect(fillRows(halfSent()).map((r) => r.userId)).toEqual(['b']);
  });
});

describe('hasInput', () => {
  it('bảng mới, kể cả công việc điền sẵn: chưa có', () => {
    const v = thue(FRESH, { ...FRESH, work: 'Chữ điền sẵn' });
    expect(hasInput(v, draftOf(v))).toBe(false);
  });
  it('có dòng đã lưu', () => {
    const v = thue(FRESH, { scores: S(), version: 1 });
    expect(hasInput(v, draftOf(v))).toBe(true);
  });
  it('có ô đang gõ chưa lưu', () => {
    const v = thue(FRESH, FRESH);
    expect(hasInput(v, draftOf(v, [['a', { text: { csat: '1' } }]]))).toBe(true);
  });
  it('dòng Trưởng phòng đã lưu hoặc đang gõ cũng tính', () => {
    const saved = halfSent({ head: row('h', 'Trưởng Phòng', 'head', { scores: S(), version: 1 }) });
    expect(hasInput(saved, draftOf(saved))).toBe(true);
    const v = halfSent();
    expect(hasInput(v, draftOf(v, [['h', { work: 'Điều hành' }]]))).toBe(true);
  });
  it('chỗ đang sửa ở team đã gửi thì không tính', () => {
    const v = halfSent();
    expect(hasInput(v, draftOf(v, [['a', { text: { csat: '1' } }]]))).toBe(false);
  });
});

describe('previousFill', () => {
  it('chép điểm, Loại C, công việc; bỏ ô trống và dấu không đánh giá', () => {
    const v = thue(FRESH, FRESH);
    const prev = thue(NO_SCORE, { scores: S(14.5, null, 14, 8, 8, 9, 8, 5), surplus: true, excluded: true, work: 'Trực chat' });
    const { edits, filled } = previousFill(v, prev, draftOf(v));
    expect(filled).toBe(1);
    expect(edits).toEqual([
      {
        userId: 'a',
        patch: {
          text: { csat: '14,5', sla: '14', solved: '8', reopen: '8', tagging: '9', notes: '8', discipline: '5' },
          surplus: true,
          work: 'Trực chat',
        },
      },
    ]);
    // toEqual coi khóa undefined như không có, nên kiểm riêng.
    expect(Object.keys(edits[0]!.patch)).toEqual(['text', 'surplus', 'work']);
    expect(Object.keys(edits[0]!.patch.text!)).not.toContain('qa');
  });

  it('công việc tháng trước trống thì không có trong patch', () => {
    const v = thue(FRESH, FRESH);
    const { edits } = previousFill(v, thue(), draftOf(v));
    expect(edits.map((e) => Object.keys(e.patch))).toEqual([['text', 'surplus'], ['text', 'surplus']]);
  });

  it('người không có điểm tháng trước: không chép công việc, nêu tên', () => {
    const v = thue(FRESH, FRESH);
    const { edits, missing } = previousFill(v, thue(NO_SCORE), draftOf(v));
    expect(edits.map((e) => e.userId)).toEqual(['a']);
    expect(missing).toEqual(['Quản Lý Một']);
  });

  it('người không có trong bảng tháng trước cũng được nêu tên', () => {
    const v = thue(FRESH, FRESH);
    const prev = managerView({ teams: [team('t1', 'Thuế', [row('a', 'An')])] });
    expect(previousFill(v, prev, draftOf(v)).missing).toEqual(['Quản Lý Một']);
  });

  it('người đang đánh dấu không đánh giá thì không nêu tên', () => {
    const v = thue(FRESH, FRESH);
    expect(previousFill(v, thue(NO_SCORE), draftOf(v, [['m', { excluded: true }]])).missing).toEqual([]);
  });

  it('không ai có điểm: không điền gì, kể cả công việc của Trưởng phòng', () => {
    const v = halfSent();
    const prev = halfSent({ head: row('h', 'Trưởng Phòng', 'head', { scores: S(), work: 'Điều hành' }) });
    expect(previousFill(v, prev, draftOf(v))).toMatchObject({ edits: [], filled: 0 });
  });

  it('Trưởng phòng: bỏ qua team đã gửi, chép công việc của mình khi tháng trước đã lưu', () => {
    const v = halfSent();
    const fill = (version: number | null, work: string) =>
      previousFill(v, headView({ head: row('h', 'Trưởng Phòng', 'head', { scores: S(), version, work }) }), draftOf(v));
    const saved = fill(1, 'Điều hành');
    expect(saved.edits.map((e) => e.userId)).toEqual(['b', 'h']);
    expect(saved.edits[1]).toEqual({ userId: 'h', patch: { work: 'Điều hành' } });
    expect(saved.filled).toBe(1);
    expect(fill(null, 'Chữ điền sẵn').edits.map((e) => e.userId)).toEqual(['b']);
    expect(fill(1, '').edits.map((e) => e.userId)).toEqual(['b']);
  });

  it('Trưởng phòng mới, tháng trước còn là Quản lý: chỉ nhận công việc', () => {
    const v = halfSent();
    const prev = headView({
      head: row('x', 'Trưởng Phòng Cũ', 'head', { scores: S() }),
      teams: [team('t2', 'Hóa đơn', [row('h', 'Trưởng Phòng', 'manager', { work: 'Cũ' }), row('b', 'Bình')])],
    });
    expect(previousFill(v, prev, draftOf(v)).edits).toEqual([
      { userId: 'b', patch: { text: FULL_TEXT, surplus: false } },
      { userId: 'h', patch: { work: 'Cũ' } },
    ]);
  });
});
