'use client';

import {
  type EvaluationTeam,
  type EvaluationView,
  isEvaluationMonthOpen,
  latestEndedMonth,
  scheduleMonthShift,
  toVnDate,
} from '@ts24-htkh/shared';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadError } from '../../components/LoadError';
import { PageHead } from '../../components/PageHead';
import { ContentSkeleton } from '../../components/shell/PageSkeleton';
import { useConfirmAction } from '../../components/useConfirmAction';
import { useFocusNext } from '../../components/useFocusNext';
import { ApiError, apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { errorMessage } from '../../lib/errors';
import { saveBlob } from '../reports/saveBlob';
import { useDirtyGuard } from '../schedule/useDirtyGuard';
import { AddPersonDialog } from './AddPersonDialog';
import { EvaluationTable } from './EvaluationTable';
import { EV_STATUS_ID, EvaluationInfo, EvaluationToolbar } from './EvaluationToolbar';
import { monthText } from './labels';
import { peopleOf, useEvaluationDraft } from './useEvaluationDraft';
import { usePreviousMonth } from './usePreviousMonth';

const api = apiClient.evaluation;

/** Trang /evaluation: Phó Trưởng phòng chấm team mình và gửi; Trưởng phòng sửa, duyệt, tải Excel. API kiểm quyền. */
export function EvaluationScreen() {
  const { me, leave } = useCurrentUser();
  const [today] = useState(() => toVnDate(new Date()));
  const [month, setMonth] = useState(() => latestEndedMonth(today));
  const [view, setView] = useState<EvaluationView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState(false);
  const draft = useEvaluationDraft(view);
  const { dirty, invalid, reset } = draft;
  const actions = useConfirmAction(() => void leave());
  const { focusNext, finalFocus } = useFocusNext();
  const monthLabel = monthText(month);
  const label = `tháng ${monthLabel}`;
  const previous = usePreviousMonth({
    month,
    view,
    draft,
    asking: actions.dialogProps.open,
    ask: actions.ask,
    setError: actions.setError,
    leave: () => void leave(),
    focusNext,
  });
  const { clearNotice } = previous;

  useEffect(() => {
    let stale = false;
    setView(null);
    reset();
    clearNotice();
    setSaved(false);
    setLoadError(null);
    api.get(month).then(
      (v) => !stale && setView(v),
      (e: unknown) => {
        if (stale) return;
        if (e instanceof ApiError && e.status === 401) void leave();
        else setLoadError(errorMessage(e));
      },
    );
    return () => {
      stale = true;
    };
  }, [me.id, month, leave, reloadKey, reset, clearNotice]);

  /**
   * Ghi rồi hiện bảng mới. 409: lấy bảng mới nhất, giữ các ô đang gõ, báo để kiểm lại.
   * 403 khi người đang chấm vừa rời bảng (đổi team, bị khóa): cũng vậy, và nêu tên người đó.
   */
  const write = async (call: () => Promise<EvaluationView>) => {
    setSaved(false);
    try {
      setView(await call());
      clearNotice();
      focusNext(EV_STATUS_ID);
    } catch (e) {
      if (!(e instanceof ApiError && (e.status === 409 || (e.status === 403 && dirty)))) throw e;
      const latest = await api.get(month);
      const typed = draft.toSave().map((r) => r.userId);
      const still = new Set(peopleOf(latest).map((r) => r.userId));
      const gone = peopleOf(view!).filter((r) => typed.includes(r.userId) && !still.has(r.userId));
      if (e.status === 403 && !gone.length) throw e;
      // Đã khóa sửa thì giữ bảng cũ: đưa số đang gõ vào bảng chỉ xem sẽ trông như điểm đã gửi.
      if (e.status === 403 && !latest.teams.some((t) => t.editable))
        throw new ApiError(e.code, e.status, 'Bảng đã khóa sửa, chỉ Trưởng phòng sửa được. Số vừa gõ không được lưu.');
      setView(latest);
      const left = gone.length
        ? ` Không còn trong bảng nên số vừa gõ không được lưu: ${gone.map((r) => r.fullName).join(', ')}.`
        : '';
      const next =
        typed.length > gone.length
          ? `Số bạn đang gõ${gone.length ? ' cho người khác' : ''} vẫn còn, kiểm tra rồi lưu lại.`
          : 'Kiểm tra lại rồi thao tác tiếp.';
      const what = e.status === 409 ? 'Bảng vừa được sửa ở nơi khác, đã lấy bản mới nhất.' : 'Đã lấy bảng mới nhất.';
      throw new ApiError(e.code, e.status, `${what}${left} ${next}`);
    }
  };
  const save = () =>
    write(async () => {
      const v = await api.save(month, draft.toSave());
      reset();
      setSaved(true);
      return v;
    });

  const askLeave = (go: () => void) => {
    const drop = { label: 'Bỏ thay đổi', run: async () => go() };
    actions.ask({
      title: 'Có thay đổi chưa lưu',
      message: `Các ô đã sửa ở ${label} chưa được lưu.`,
      cancelLabel: 'Ở lại',
      // Còn ô sai thì không lưu được: chỉ còn ở lại hoặc bỏ.
      ...(invalid
        ? { confirmLabel: drop.label, danger: true, run: drop.run }
        : {
            alt: drop,
            confirmLabel: 'Lưu',
            run: async () => {
              await save();
              go();
            },
          }),
    });
  };
  useDirtyGuard(dirty, askLeave);
  const shift = (n: number) => {
    const go = () => setMonth((m) => scheduleMonthShift(m, n));
    if (dirty) askLeave(go);
    else go();
  };

  const askSave = () =>
    actions.ask({ title: 'Lưu điểm', message: `Lưu các ô đã sửa của ${label}.`, confirmLabel: 'Lưu', run: save });
  const askSubmit = (team: EvaluationTeam, group: string) =>
    actions.ask({
      title: group ? `Gửi thay ${group}?` : 'Gửi Trưởng phòng?',
      message: group
        ? `${team.name}: Phó Trưởng phòng sẽ không sửa được điểm ${label} nữa.`
        : `Gửi rồi thì chỉ Trưởng phòng sửa được điểm ${label} của team.`,
      confirmLabel: group ? 'Gửi thay' : 'Gửi',
      run: () => write(() => api.submit(month, team.id)),
    });
  const askApprove = () => {
    const word = view!.approvedAt ? 'Duyệt lại' : 'Duyệt';
    actions.ask({
      title: `${word} bảng ${label}?`,
      message: view!.approvedAt
        ? 'Bản đã duyệt trước được thay bằng bảng đang hiện.'
        : 'File Excel lấy theo bản đã duyệt. Duyệt rồi vẫn sửa và duyệt lại được.',
      confirmLabel: word,
      run: () => write(() => api.approve(month, view!.version)),
    });
  };
  const download = async () => {
    setDownloading(true);
    actions.setError(null);
    try {
      const { blob, fileName } = await api.file(month);
      await saveBlob(blob, fileName);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) void leave();
      else actions.setError(errorMessage(e));
    } finally {
      setDownloading(false);
    }
  };

  const busy = actions.busy || downloading || previous.loading;
  const desc =
    me.role === 'head'
      ? 'Bảng của cả phòng, gộp từ các team.'
      : `${view?.teams[0] ? `${view.teams[0].name}. ` : ''}Bạn chấm nhân viên của team và chính mình.`;
  return (
    <>
      <PageHead title="Đánh giá nhân viên" desc={desc} />
      <EvaluationToolbar
        label={`Tháng ${monthLabel}`}
        onShift={shift}
        canNext={isEvaluationMonthOpen(scheduleMonthShift(month, 1), today)}
        view={view}
        busy={busy}
        downloading={downloading}
        dirty={dirty}
        saved={saved && !dirty}
        invalid={invalid}
        canLoadPrevious={previous.canLoad}
        loadingPrevious={previous.loading}
        onLoadPrevious={() => void previous.load()}
        onSave={askSave}
        onSubmit={askSubmit}
        onApprove={askApprove}
        onDownload={() => void download()}
        onAddPerson={() => setAdding(true)}
      />
      {loadError && <LoadError message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />}
      {actions.error && (
        <p role="alert" className="banner-error">
          {actions.error}
        </p>
      )}
      {previous.notice && (
        <div role="status" className="ev-note">
          {previous.notice}
        </div>
      )}
      {!view && !loadError && <ContentSkeleton />}
      {view?.head && <EvaluationInfo view={view} busy={busy} dirty={dirty} onSubmit={askSubmit} />}
      {view &&
        (view.head || view.teams.some((t) => t.rows.length) ? (
          <EvaluationTable key={month} view={view} draft={draft} label={label} />
        ) : (
          <div className="sch-empty">
            <p>Team của bạn không có ai trong bảng {label}.</p>
          </div>
        ))}
      {adding && view && (
        <AddPersonDialog
          candidates={view.candidates}
          onClose={() => setAdding(false)}
          onPick={(c) => {
            setAdding(false);
            actions.ask({
              title: `Thêm ${c.fullName}?`,
              message: `Thêm vào ${c.teamName}, bảng ${label}. Thêm nhầm thì đánh dấu không đánh giá.`,
              confirmLabel: 'Thêm',
              run: () => write(() => api.addPerson(month, c.userId)),
            });
          }}
        />
      )}
      <ConfirmDialog {...actions.dialogProps} finalFocus={finalFocus} />
    </>
  );
}
