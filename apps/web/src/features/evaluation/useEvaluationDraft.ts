'use client';

import {
  type EvaluationRow,
  type EvaluationSaveInput,
  type EvaluationView,
  parseScore,
  SCORE_KEYS,
  SCORE_MAX,
  type ScoreKey,
  type Scores,
} from '@ts24-htkh/shared';
import { useCallback, useState } from 'react';

export interface DraftRow {
  text: Record<ScoreKey, string>;
  surplus: boolean;
  excluded: boolean;
  work: string;
}
/** Chỉ những ô đã sửa: tải lại bảng thì ô không sửa theo bản mới. */
export type Patch = Partial<Omit<DraftRow, 'text'>> & { text?: Partial<DraftRow['text']> };

/** Ô trống hoặc sai coi như chưa có điểm. */
export function scoresOf(d: DraftRow): Scores {
  return Object.fromEntries(
    SCORE_KEYS.map((k) => {
      const v = parseScore(d.text[k], SCORE_MAX[k]);
      return [k, v === 'invalid' ? null : v];
    }),
  ) as Scores;
}
export const isBad = (d: DraftRow, k: ScoreKey) => parseScore(d.text[k], SCORE_MAX[k]) === 'invalid';

/** Điểm thành chữ trong ô nhập, dấu phẩy. */
export const scoreText = (v: number | null) => (v === null ? '' : String(v).replace('.', ','));
export const peopleOf = (v: EvaluationView) => [...(v.head ? [v.head] : []), ...v.teams.flatMap((t) => t.rows)];

const toDraft = (r: EvaluationRow, p?: Patch): DraftRow => ({
  surplus: r.surplus,
  excluded: r.excluded,
  work: r.work,
  ...p,
  text: {
    ...(Object.fromEntries(SCORE_KEYS.map((k) => [k, scoreText(r.scores[k])])) as DraftRow['text']),
    ...p?.text,
  },
});

const isChanged = (r: EvaluationRow, d: DraftRow) =>
  d.surplus !== r.surplus ||
  d.excluded !== r.excluded ||
  d.work !== r.work ||
  SCORE_KEYS.some((k) => parseScore(d.text[k], SCORE_MAX[k]) !== r.scores[k]);

/** Bỏ các ô trùng giá trị trong bảng, để ô gõ rồi trả về số cũ không đè số mới của người khác. */
function prune(all: Record<string, Patch>, view: EvaluationView): Record<string, Patch> {
  const next = { ...all };
  for (const r of peopleOf(view)) {
    const p = next[r.userId];
    if (!p) continue;
    const text = Object.fromEntries(
      SCORE_KEYS.filter((k) => p.text?.[k] !== undefined && parseScore(p.text[k], SCORE_MAX[k]) !== r.scores[k]).map((k) => [k, p.text![k]]),
    );
    const kept: Patch = { ...p, text };
    if (p.surplus === r.surplus) delete kept.surplus;
    if (p.excluded === r.excluded) delete kept.excluded;
    if (p.work === r.work) delete kept.work;
    next[r.userId] = kept;
  }
  return next;
}

/** Chỉ giữ ô đã sửa; điểm giữ dạng chữ người dùng gõ. */
export function useEvaluationDraft(view: EvaluationView | null) {
  const [patches, setPatches] = useState<Record<string, Patch>>({});
  const [seen, setSeen] = useState(view);
  // Bảng mới về: bỏ ô trùng bản cũ (đã trả về như trước) và ô trùng bản mới.
  if (view && view !== seen) {
    setSeen(view);
    setPatches((all) => prune(seen ? prune(all, seen) : all, view));
  }
  const rowOf = (r: EvaluationRow) => toDraft(r, patches[r.userId]);

  const editable = view
    ? [...(view.head ? [view.head] : []), ...view.teams.filter((t) => t.editable).flatMap((t) => t.rows)]
    : [];
  const changed = editable
    .filter((r) => patches[r.userId])
    .map((r) => ({ r, d: rowOf(r) }))
    .filter(({ r, d }) => isChanged(r, d));

  return {
    rowOf,
    edit: (userId: string, patch: Patch) =>
      setPatches((all) => {
        const old = all[userId];
        return { ...all, [userId]: { ...old, ...patch, text: { ...old?.text, ...patch.text } } };
      }),
    dirty: changed.length > 0,
    invalid: changed.some(({ d }) => SCORE_KEYS.some((k) => isBad(d, k))),
    toSave: (): EvaluationSaveInput['rows'] =>
      changed.map(({ r, d }) => ({
        userId: r.userId,
        version: r.version,
        scores: scoresOf(d),
        surplus: d.surplus,
        excluded: d.excluded,
        work: d.work,
      })),
    reset: useCallback(() => setPatches({}), []),
  };
}
export type EvaluationDraft = ReturnType<typeof useEvaluationDraft>;
