import {
  type EvaluationRow,
  gradeOf,
  isComplete,
  MAX_WORK_TEXT,
  SCORE_GROUPS,
  SCORE_KEYS,
  SCORE_LABEL,
  SCORE_MAX,
  type ScoreKey,
  type Scores,
  sumScores,
} from '@ts24-htkh/shared';
import { Fragment, type ReactNode, useId } from 'react';
import { fmtScore, personNote } from './labels';
import { type EvaluationDraft, isBad, scoresOf } from './useEvaluationDraft';

/** Số cột của bảng: tên, 8 điểm, 3 điểm nhóm, tổng, xếp loại, công việc. */
export const COLUMNS = SCORE_KEYS.length + SCORE_GROUPS.length + 4;

/** Nhãn cột chỉ hiện khi mỗi người là một thẻ (màn hẹp). `named`: ô nhập trong ô đã có tên, trình đọc bỏ qua nhãn. */
const Label = ({ named = false, children }: { named?: boolean; children: ReactNode }) => (
  <span className="ev-lab" aria-hidden={named || undefined}>
    {children}
  </span>
);

/** Ô điểm, điểm nhóm, tổng của một hàng. `cell` vẽ ô điểm; bỏ trống thì hiện số. */
export function ScoreCells({ scores, cell }: { scores: Scores; cell?: (key: ScoreKey) => ReactNode }) {
  return (
    <>
      {SCORE_GROUPS.map((g, i) => (
        <Fragment key={g.label}>
          {g.keys.map((k) => (
            <td key={k} className={`g${i + 1}`}>
              <Label named={!!cell}>
                {SCORE_LABEL[k]} /{SCORE_MAX[k]}
              </Label>
              {cell ? cell(k) : scores[k] === null ? '–' : fmtScore(scores[k])}
            </td>
          ))}
          <td className={`ev-sum g${i + 1}`}>
            <Label>
              <span className="visually-hidden">Điểm nhóm </span>
              {g.label} /{g.max}
            </Label>
            {fmtScore(sumScores(scores, g.keys))}
          </td>
        </Fragment>
      ))}
      <td className="ev-tot">
        <Label>Tổng</Label>
        {fmtScore(sumScores(scores))}
      </td>
    </>
  );
}

/** Chưa đủ điểm thì chưa xếp loại: tổng dở dang luôn ra Loại D. */
export function GradeCell({ scores, surplus, children }: { scores: Scores; surplus: boolean; children?: ReactNode }) {
  const grade = isComplete(scores) ? gradeOf(sumScores(scores), surplus) : null;
  return (
    <td className="ev-gc">
      <Label named={!!children}>Xếp loại</Label>
      {children || (grade ? <span className={`ev-gr ${grade}`}>Loại {grade}</span> : '–')}
    </td>
  );
}

interface Props {
  row: EvaluationRow;
  draft: EvaluationDraft;
  editable: boolean;
  /** Dòng Trưởng phòng: điểm là trung bình phòng, chỉ nhập phần công việc. */
  average?: Scores;
  open: boolean;
  onToggle: () => void;
}

/** Một người: hàng điểm và hàng "Công việc" mở ra bên dưới. */
export function EvaluationPersonRow({ row, draft, editable, average, open, onToggle }: Props) {
  const id = useId();
  const d = draft.rowOf(row);
  const scores = average ?? scoresOf(d);
  const total = sumScores(scores);
  const canPick = editable && !average && !d.excluded && isComplete(scores) && total >= 70 && total < 85;

  const input = (k: ScoreKey) => {
    const bad = isBad(d, k);
    return (
      <>
        <input
          className="ev-in"
          inputMode="decimal"
          autoComplete="off"
          maxLength={5}
          aria-label={`${SCORE_LABEL[k]}, ${row.fullName}`}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? `${id}-${k}` : undefined}
          value={d.text[k]}
          onChange={(e) => draft.edit(row.userId, { text: { [k]: e.target.value } })}
        />
        {bad && (
          <span className="ev-err" id={`${id}-${k}`}>
            0–{SCORE_MAX[k]}
          </span>
        )}
      </>
    );
  };

  return (
    <>
      <tr className={d.excluded ? 'off' : undefined}>
        <th scope="row" className="nm">
          {row.fullName}
          <small>
            {personNote(row)}
            {average && ' · trung bình phòng'}
          </small>
          {d.excluded && <small className="ev-off">Không đánh giá</small>}
        </th>
        <ScoreCells scores={scores} cell={editable && !average ? input : undefined} />
        <GradeCell scores={scores} surplus={d.surplus}>
          {canPick && (
            <select
              className="ev-pick"
              aria-label={`Xếp loại, ${row.fullName}`}
              value={d.surplus ? 'C' : 'B'}
              onChange={(e) => draft.edit(row.userId, { surplus: e.target.value === 'C' })}
            >
              <option value="B">Loại B</option>
              <option value="C">Loại C</option>
            </select>
          )}
        </GradeCell>
        <td className="ev-act">
          <button type="button" className="text-btn" aria-expanded={open} aria-label={`${open ? 'Đóng công việc' : 'Công việc'}: ${row.fullName}`} onClick={onToggle}>
            {open ? 'Đóng' : 'Công việc'}
          </button>
        </td>
      </tr>
      {open && (
        <tr className="ev-work">
          <td colSpan={COLUMNS}>
            {editable ? (
              <>
                <label htmlFor={`${id}-w`}>
                  Yêu cầu minh chứng và công việc <span className="visually-hidden">của {row.fullName}</span>
                </label>
                <textarea
                  id={`${id}-w`}
                  maxLength={MAX_WORK_TEXT}
                  value={d.work}
                  onChange={(e) => draft.edit(row.userId, { work: e.target.value })}
                />
                {!average && (
                  <label className="ev-chk">
                    <input
                      type="checkbox"
                      checked={d.excluded}
                      onChange={(e) => draft.edit(row.userId, { excluded: e.target.checked })}
                    />
                    Không đánh giá tháng này (nghỉ dài ngày); người này không vào file Excel và không tính trung bình
                  </label>
                )}
              </>
            ) : (
              <>
                <b>Yêu cầu minh chứng và công việc</b>
                <div className="ev-text">{d.work || 'Chưa nhập.'}</div>
              </>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
