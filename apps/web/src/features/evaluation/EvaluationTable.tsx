'use client';

import { averageScores, EMPTY_SCORES, type EvaluationView, SCORE_GROUPS, SCORE_LABEL, SCORE_MAX } from '@ts24-htkh/shared';
import { Fragment, useState } from 'react';
import { COLUMNS, EvaluationPersonRow, GradeCell, ScoreCells } from './EvaluationPersonRow';
import { shownTeams } from './labels';
import { type EvaluationDraft, scoresOf } from './useEvaluationDraft';

/** Bảng điểm một tháng. Trưởng phòng: cả phòng, có dòng của mình và Trung bình phòng. Màn hẹp: mỗi người một thẻ. */
export function EvaluationTable({ view, draft, label }: { view: EvaluationView; draft: EvaluationDraft; label: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const teams = shownTeams(view.teams);
  const { head } = view;
  const average =
    head &&
    (averageScores(
      teams
        .flatMap(({ team }) => team.rows)
        .map(draft.rowOf)
        .filter((d) => !d.excluded)
        .map(scoresOf),
    ) ??
      EMPTY_SCORES);
  const person = (userId: string) => ({
    draft,
    open: open === userId,
    onToggle: () => setOpen((o) => (o === userId ? null : userId)),
  });

  return (
    <div className="ev-wrap">
      <table className="ev-table" aria-label={`Bảng đánh giá ${label}`}>
        <colgroup>
          <col className="c-nm" />
          {SCORE_GROUPS.map((g) => (
            <Fragment key={g.label}>
              <col span={g.keys.length} className="c-score" />
              <col className="c-sum" />
            </Fragment>
          ))}
          <col className="c-score" />
          <col className="c-grade" />
          <col className="c-act" />
        </colgroup>
        <thead>
          <tr className="grp">
            <th scope="col" rowSpan={2} className="nm">
              Nhân viên
            </th>
            {SCORE_GROUPS.map((g) => (
              <th key={g.label} scope="colgroup" colSpan={g.keys.length + 1}>
                {g.label} ({g.max})
              </th>
            ))}
            <th scope="colgroup" colSpan={3}>
              Kết quả
            </th>
          </tr>
          <tr>
            {SCORE_GROUPS.map((g) => (
              <Fragment key={g.label}>
                {g.keys.map((k) => (
                  <th key={k} scope="col">
                    {SCORE_LABEL[k]}
                    <br />/{SCORE_MAX[k]}
                  </th>
                ))}
                <th scope="col">Điểm nhóm</th>
              </Fragment>
            ))}
            <th scope="col">
              Tổng
              <br />
              /100
            </th>
            <th scope="col">Xếp loại</th>
            <th scope="col">Công việc</th>
          </tr>
        </thead>
        <tbody>
          {head && average && <EvaluationPersonRow row={head} average={average} editable {...person(head.userId)} />}
          {teams.map(({ team, label: group }) => (
            <Fragment key={team.id}>
              {head && (
                <tr className="ev-team">
                  <td colSpan={COLUMNS}>
                    <span>
                      {group} ({team.name})
                    </span>
                  </td>
                </tr>
              )}
              {team.rows.map((r) => (
                <EvaluationPersonRow key={r.userId} row={r} editable={team.editable} {...person(r.userId)} />
              ))}
            </Fragment>
          ))}
          {average && (
            <tr className="ev-avg">
              <th scope="row" className="nm">
                Trung bình phòng
              </th>
              <ScoreCells scores={average} />
              <GradeCell scores={average} surplus={false} />
              <td className="ev-act" />
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
