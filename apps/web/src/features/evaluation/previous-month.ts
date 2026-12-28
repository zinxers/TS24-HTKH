import { type EvaluationRow, type EvaluationView, SCORE_KEYS } from '@ts24-htkh/shared';
import { type EvaluationDraft, type Patch, peopleOf, scoreText } from './useEvaluationDraft';

/** Người điền được điểm tháng trước: team chưa gửi của tháng chưa duyệt. Rỗng thì ẩn nút. */
export const fillRows = (view: EvaluationView): EvaluationRow[] =>
  view.approvedAt ? [] : view.teams.filter((t) => t.editable && !t.submitted).flatMap((t) => t.rows);

/** Có dòng đã lưu hoặc ô đang gõ trong phạm vi sẽ điền. Công việc app điền sẵn không tính. */
export function hasInput(view: EvaluationView, draft: EvaluationDraft): boolean {
  const typed = new Set(draft.toSave().map((r) => r.userId));
  return [...fillRows(view), ...(view.head ? [view.head] : [])].some((r) => r.version !== null || typed.has(r.userId));
}

/** Các ô cần điền từ bảng tháng trước. Ô trống của tháng trước không xóa ô đang có. */
export function previousFill(view: EvaluationView, previous: EvaluationView, draft: EvaluationDraft) {
  const before = new Map(peopleOf(previous).map((r) => [r.userId, r]));
  const edits: { userId: string; patch: Patch }[] = [];
  const missing: string[] = [];
  for (const r of fillRows(view)) {
    const old = before.get(r.userId);
    const scored = old ? SCORE_KEYS.filter((k) => old.scores[k] !== null) : [];
    // Chưa có điểm thì công việc chỉ là chữ app điền sẵn từ tháng xa hơn.
    if (!old || !scored.length) {
      if (!draft.rowOf(r).excluded) missing.push(r.fullName);
      continue;
    }
    const text = Object.fromEntries(scored.map((k) => [k, scoreText(old.scores[k])]));
    edits.push({ userId: r.userId, patch: { text, surplus: old.surplus, ...(old.work && { work: old.work }) } });
  }
  const filled = edits.length;
  const oldHead = view.head && before.get(view.head.userId);
  if (filled && oldHead && oldHead.version !== null && oldHead.work)
    edits.push({ userId: oldHead.userId, patch: { work: oldHead.work } });
  return { edits, filled, missing };
}
