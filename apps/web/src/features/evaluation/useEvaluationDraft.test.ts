import { act, renderHook } from '@testing-library/react';
import type { EvaluationView } from '@ts24-htkh/shared';
import { describe, expect, it } from 'vitest';
import { FULL, headView, managerView, row, S, team } from './evaluation.fixtures';
import { useEvaluationDraft } from './useEvaluationDraft';

const setup = (view: EvaluationView = managerView()) =>
  renderHook(({ v }) => useEvaluationDraft(v), { initialProps: { v: view } });

describe('useEvaluationDraft', () => {
  it('chưa sửa thì hiện dữ liệu đã lưu, dấu phẩy; không có gì để lưu', () => {
    const v = managerView({ teams: [team('t1', 'Thuế', [row('a', 'An', 'staff', { scores: S(14.5) })])] });
    const { result } = setup(v);
    const r = result.current.rowOf(v.teams[0]!.rows[0]!);
    expect(r.text.csat).toBe('14,5');
    expect(r.text.qa).toBe('');
    expect(result.current).toMatchObject({ dirty: false, invalid: false });
    expect(result.current.toSave()).toEqual([]);
  });

  it('toSave chỉ có dòng đã sửa, đổi chữ thành số, kèm version', () => {
    const { result } = setup();
    act(() => result.current.edit('a', { text: { csat: '14,5' } }));
    act(() => result.current.edit('a', { text: { qa: '' }, work: 'Trực chat' }));
    expect(result.current.dirty).toBe(true);
    expect(result.current.toSave()).toEqual([
      { userId: 'a', version: 1, scores: { ...FULL, csat: 14.5, qa: null }, surplus: false, excluded: false, work: 'Trực chat' },
    ]);
  });

  it('gõ lại đúng giá trị cũ thì hết "chưa lưu"', () => {
    const { result } = setup();
    act(() => result.current.edit('a', { text: { csat: '1' } }));
    act(() => result.current.edit('a', { text: { csat: '16' } }));
    expect(result.current.dirty).toBe(false);
  });

  it('điểm vượt mức hoặc không phải số → invalid', () => {
    const { result } = setup();
    for (const [text, invalid] of [['21', true], ['x', true], ['14,55', true], ['20', false]] as const) {
      act(() => result.current.edit('a', { text: { csat: text } }));
      expect(result.current.invalid).toBe(invalid);
    }
  });

  it('bảng tải lại: ô đang gõ giữ nguyên, ô không sửa theo bản mới, version mới', () => {
    const { result, rerender } = setup();
    act(() => result.current.edit('a', { text: { csat: '10' } }));
    const fresh = row('a', 'An', 'staff', { scores: { ...FULL, qa: 3 }, version: 2 });
    rerender({ v: managerView({ teams: [team('t1', 'Thuế', [fresh])] }) });
    expect(result.current.toSave()).toEqual([
      expect.objectContaining({ version: 2, scores: { ...FULL, csat: 10, qa: 3 } }),
    ]);
  });

  it('ô gõ rồi trả về số cũ thì theo bản mới, ô khác trong dòng vẫn giữ', () => {
    const { result, rerender } = setup();
    act(() => result.current.edit('a', { text: { csat: '17', qa: '5' }, work: 'x' }));
    act(() => result.current.edit('a', { text: { csat: '16' }, work: '' }));
    const fresh = row('a', 'An', 'staff', { scores: { ...FULL, csat: 18 }, work: 'Mới', version: 2 });
    rerender({ v: managerView({ teams: [team('t1', 'Thuế', [fresh])] }) });
    expect(result.current.toSave()).toEqual([
      expect.objectContaining({ version: 2, scores: { ...FULL, csat: 18, qa: 5 }, work: 'Mới' }),
    ]);
  });

  it('ô đang gõ trùng bản mới thì lần tải sau theo bản mới nhất', () => {
    const at = (csat: number, version: number) =>
      managerView({ teams: [team('t1', 'Thuế', [row('a', 'An', 'staff', { scores: { ...FULL, csat }, version })])] });
    const { result, rerender } = setup();
    act(() => result.current.edit('a', { text: { csat: '18' } }));
    rerender({ v: at(18, 2) });
    rerender({ v: at(15, 3) });
    expect(result.current.dirty).toBe(false);
  });

  it('team không còn sửa được thì chỗ đang gõ không tính là chưa lưu', () => {
    const { result, rerender } = setup();
    act(() => result.current.edit('a', { text: { csat: '10' } }));
    rerender({ v: managerView({ teams: [{ ...managerView().teams[0]!, editable: false }] }) });
    expect(result.current.dirty).toBe(false);
  });

  it('dòng Trưởng phòng lưu được phần công việc; reset bỏ hết', () => {
    const { result } = setup(headView());
    act(() => result.current.edit('h', { work: 'Điều hành' }));
    expect(result.current.toSave()).toEqual([expect.objectContaining({ userId: 'h', version: null, work: 'Điều hành' })]);
    act(() => result.current.reset());
    expect(result.current.dirty).toBe(false);
  });
});
