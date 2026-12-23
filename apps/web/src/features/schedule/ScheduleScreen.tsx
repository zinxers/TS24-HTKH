'use client';

import {
  checkSchedulePlan,
  scheduleMonthOf,
  scheduleMonthShift,
  toVnDate,
  type ScheduleDay,
  type SchedulePlan,
  type ScheduleView,
} from '@ts24-htkh/shared';
import { useEffect, useMemo, useState } from 'react';
import { BusyLabel } from '../../components/BusyLabel';
import { LoadError } from '../../components/LoadError';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageHead } from '../../components/PageHead';
import { ContentSkeleton } from '../../components/shell/PageSkeleton';
import { ApiError, apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { errorMessage } from '../../lib/errors';
import { useConfirmAction } from '../../components/useConfirmAction';
import { useFocusNext } from '../../components/useFocusNext';
import { saveBlob } from '../reports/saveBlob';
import { editedCells, toggleCell } from './edit-cell';
import { HolidayPanel } from './HolidayPanel';
import { RecalcOptions, type RecalcChoice } from './RecalcOptions';
import { ScheduleLegend, ScheduleTable } from './ScheduleTable';
import { PublishedHint } from './PublishedHint';
import { SCH_MONTH_ID, SCH_STATUS_ID, ScheduleToolbar } from './ScheduleToolbar';
import { ScheduleWarnings, warningText } from './ScheduleWarnings';
import { useDirtyGuard } from './useDirtyGuard';
import { WeekLine } from './WeekLine';
import { YearPlanDialog } from './YearPlanDialog';

/**
 * Trang /schedule. Mọi vai trò xem bản công bố; Trưởng phòng thêm bản nháp, sửa ô, tạo, công bố.
 * Ẩn/hiện chỉ là gợi ý; API kiểm quyền.
 */
export function ScheduleScreen() {
  const { me, leave } = useCurrentUser();
  const isHead = me.role === 'head';
  const [month, setMonth] = useState(() => scheduleMonthOf(toVnDate(new Date())));
  const [view, setView] = useState<ScheduleView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Bản nháp đang sửa trên máy, chưa lưu; null = không có sửa.
  const [edited, setEdited] = useState<SchedulePlan | null>(null);
  const [showDraft, setShowDraft] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [yearPlanOpen, setYearPlanOpen] = useState(false);
  const [holidayOpen, setHolidayOpen] = useState(false);
  // Ổn định qua các lần render để hộp thoại không tải lại số ngày lễ.
  const authLost = useMemo(() => () => void leave(), [leave]);
  const actions = useConfirmAction(() => void leave());
  const { focusNext, finalFocus } = useFocusNext();
  const monthLabel = `${month.slice(5)}/${month.slice(0, 4)}`;
  const label = `tháng ${monthLabel}`;

  useEffect(() => {
    let stale = false;
    setView(null);
    setEdited(null);
    setLoadError(null);
    apiClient.schedule.get(month).then(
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
  }, [me.id, month, leave, reloadKey]);

  const dirty = edited !== null;
  const changed = useMemo(
    () => (edited && view?.draft ? editedCells(view.draft, edited) : new Set<string>()),
    [edited, view],
  );
  const draft = edited ?? view?.draft ?? null;
  const drafting = isHead && showDraft && draft !== null;
  const shown = drafting ? draft : (view?.published ?? null);
  const warnings = useMemo(
    () => (drafting && draft ? checkSchedulePlan(draft, view?.holidays) : []),
    [drafting, draft, view],
  );
  const version = view?.version ?? 0;
  const lost = dirty ? ' Các ô sửa chưa lưu sẽ mất.' : '';
  const weeks = draft?.weeks.length ?? 0;
  const prev = scheduleMonthShift(month, -1);
  const prevLabel = `${prev.slice(5)}/${prev.slice(0, 4)}`;

  const apply = (v: ScheduleView) => {
    setView(v);
    setEdited(null);
  };
  // Đổi ngày lễ: tải lại lịch để ô và cảnh báo tính lại; giữ các ô đang sửa trên máy.
  const reload = () =>
    apiClient.schedule.get(month).then(
      // Đã sang tháng khác trong lúc chờ thì bỏ kết quả.
      (v) => setView((cur) => (cur?.month === v.month ? v : cur)),
      (e: unknown) => {
        if (e instanceof ApiError && e.status === 401) void leave();
        else actions.setError(errorMessage(e));
      },
    );
  // Lưu lỗi thì useConfirmAction hiện lỗi và không gọi go(): ở lại, giữ ô đã sửa.
  const save = async () => apply(await apiClient.schedule.saveDraft(month, edited!, version));
  const askLeave = (go: () => void) =>
    actions.ask({
      title: `Lưu ${changed.size} ô đã sửa?`,
      message: `Các ô đã sửa ở ${label} chưa được lưu vào bản nháp.`,
      cancelLabel: 'Ở lại',
      alt: { label: 'Bỏ thay đổi', run: async () => go() },
      confirmLabel: 'Lưu nháp',
      run: async () => {
        await save();
        go();
      },
    });
  useDirtyGuard(dirty, askLeave);
  const shift = (n: number) => {
    const go = () => setMonth((m) => scheduleMonthShift(m, n));
    if (dirty) askLeave(go);
    else go();
  };
  const download = () => {
    // Tải bản nháp đã lưu trên server; ô chưa lưu không có trong file nên hỏi trước.
    if (!(dirty && drafting)) return void downloadNow();
    actions.ask({
      title: 'Tải Excel',
      message: 'File tải về là bản nháp đã lưu, không có các ô chưa lưu.',
      confirmLabel: 'Tải',
      run: downloadNow,
    });
  };
  const downloadNow = async () => {
    setDownloading(true);
    actions.setError(null);
    try {
      const { blob, fileName } = await apiClient.schedule.file(
        month,
        drafting ? 'draft' : 'published',
      );
      await saveBlob(blob, fileName);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) void leave();
      else actions.setError(errorMessage(e));
    } finally {
      setDownloading(false);
    }
  };
  const discard = () =>
    actions.ask({
      title: 'Bỏ thay đổi?',
      message: `Bỏ ${changed.size} ô đã sửa ở ${label}, trở về bản nháp đã lưu.`,
      confirmLabel: 'Bỏ thay đổi',
      danger: true,
      run: async () => {
        focusNext([...changed][0]!); // nút Bỏ thay đổi sắp mất: focus về ô đã sửa
        setEdited(null);
      },
    });
  const edit = {
    onSync: () =>
      actions.ask({
        title: 'Cập nhật nhân sự',
        message: `Bỏ người đã khóa, thêm người mới vào bản nháp ${label}.${lost}`,
        confirmLabel: 'Cập nhật',
        run: async () => apply(await apiClient.schedule.syncPeople(month, version)),
      }),
    onRecalculate: () => {
      let choice: RecalcChoice = weeks > 1 ? 'week1' : 'prev';
      actions.ask({
        title: `Tính lại lịch ${monthLabel}`,
        message: 'Chỉnh tay ở các tuần được tính lại sẽ mất.',
        confirmLabel: 'Tính lại',
        danger: true,
        body: (
          <RecalcOptions
            weeks={weeks}
            prevLabel={prevLabel}
            hasPrev={!!view?.hasPrev}
            initial={choice}
            onChange={(c) => (choice = c)}
          />
        ),
        run: async () =>
          apply(
            await (choice === 'week1'
              ? apiClient.schedule.recalculate(month, draft!, version)
              : apiClient.schedule.regenerate(month, version)),
          ),
      });
    },
    canRecalculate: weeks > 1 || !!view?.hasPrev,
    canPublish: dirty || view?.status !== 'published',
    onSave: () =>
      actions.ask({
        title: 'Lưu nháp',
        message: `Lưu các ô đã sửa vào bản nháp ${label}.`,
        confirmLabel: 'Lưu nháp',
        run: async () => {
          await save();
          focusNext(SCH_STATUS_ID);
        },
      }),
    onPublish: () =>
      actions.ask({
        title: `Công bố lịch ${label}?`,
        message: `Mọi người sẽ thấy lịch này.${dirty ? ` ${changed.size} ô đã sửa được lưu trước.` : ''}`,
        highlight: warnings.length > 0 ? `Còn ${warnings.length} cảnh báo, vẫn công bố được:` : undefined,
        body: warnings.length > 0 && (
          <ul className="list">
            {warnings.slice(0, 5).map((w, i) => (
              <li key={i}>{warningText(w, draft!)}</li>
            ))}
            {warnings.length > 5 && <li>và {warnings.length - 5} cảnh báo khác</li>}
          </ul>
        ),
        confirmLabel: 'Công bố',
        run: async () => {
          let v = version;
          if (edited) {
            // Áp bản vừa lưu ngay: công bố lỗi thì lần bấm sau gửi version mới, không lưu lại.
            const saved = await apiClient.schedule.saveDraft(month, edited, version);
            apply(saved);
            v = saved.version!;
          }
          apply(await apiClient.schedule.publish(month, v));
          focusNext(SCH_STATUS_ID);
        },
      }),
  };
  const create = () =>
    actions.ask({
      title: 'Tạo lịch',
      message: `Tạo lịch ${label} từ danh sách nhân sự đang hoạt động.${
        view?.firstMonth
          ? ' Tháng đầu tiên: sau này không tạo được lịch các tháng trước tháng này.'
          : ''
      }`,
      confirmLabel: 'Tạo lịch',
      run: async () => apply(await apiClient.schedule.create(month)),
    });

  const toggle = (userId: string, week: number, day: ScheduleDay) => {
    const next = toggleCell(draft!, userId, week, day);
    setEdited(editedCells(view!.draft!, next).size > 0 ? next : null); // bấm trả về như cũ thì hết "chưa lưu"
  };
  const busy = actions.busy || downloading;
  return (
    <>
      <PageHead
       
        title="Lịch làm việc"
        desc="Lịch trực thứ Bảy và OFF chiều theo tuần."
      >
        {shown && (
          <button
            type="button"
            className={isHead ? 'btn btn-secondary sch-wide' : 'btn btn-secondary'}
            disabled={busy}
            aria-busy={downloading}
            onClick={() => void download()}
          >
            <BusyLabel busy={downloading} label="Tải Excel" busyLabel="Đang tạo file…" />
          </button>
        )}
        {isHead && (
          <button
            type="button"
            className="btn btn-secondary sch-wide"
            disabled={busy}
            onClick={() => setYearPlanOpen(true)}
          >
            Kế hoạch năm
          </button>
        )}
      </PageHead>
      <WeekLine />
      <ScheduleToolbar
        label={`Tháng ${monthLabel}`}
        onShift={shift}
        // Người khác chỉ biết đã công bố hay chưa, không biết có bản nháp.
        status={isHead ? view?.status : view ? (view.published ? 'published' : 'draft') : undefined}
        editedCount={changed.size}
        showDraft={showDraft}
        onShowDraft={isHead && view?.draft ? setShowDraft : undefined}
        edit={drafting ? edit : undefined}
        busy={busy}
        downloading={downloading}
        more={
          isHead
            ? [...(shown ? [{ label: 'Tải Excel', onSelect: () => void download() }] : []), { label: 'Kế hoạch năm', onSelect: () => setYearPlanOpen(true) }]
            : undefined
        }
      />
      {loadError && <LoadError message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />}
      {actions.error && (
        <p role="alert" className="banner-error">
          {actions.error}
        </p>
      )}
      {!view && !loadError && <ContentSkeleton />}
      {view && isHead && (
        <HolidayPanel month={month} open={holidayOpen} onOpen={setHolidayOpen} onChanged={() => void reload()} />
      )}
      <div className="sch-main">
        {view && drafting && (
          <ScheduleWarnings key={month} warnings={warnings} plan={draft!} editedCount={changed.size} busy={busy} onDiscard={discard} />
        )}
        {view && shown && (
          <>
            <ScheduleTable
              plan={shown}
              label={label}
              holidays={view.holidays}
              edited={drafting ? changed : undefined}
              onToggle={drafting ? toggle : undefined}
              meId={me.id}
            />
            <ScheduleLegend editing={drafting} />
          </>
        )}
        {view && !shown && isHead && view.status === 'none' && (
          <div className="sch-empty">
            <p>Tháng {monthLabel} chưa có lịch.</p>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={create}>
              Tạo lịch tháng {monthLabel}
            </button>
          </div>
        )}
        {view && !shown && !(isHead && view.status === 'none') && (
          <div className="sch-empty">
            <p>{isHead ? 'Tháng này chưa có bản công bố. Chuyển sang Bản nháp để xem.' : `Lịch ${label} chưa được công bố.`}</p>
            {!isHead && (
              <PublishedHint
                month={month}
                onGo={(m) => {
                  focusNext(SCH_MONTH_ID);
                  setMonth(m);
                }}
              />
            )}
          </div>
        )}
      </div>
      <ConfirmDialog {...actions.dialogProps} finalFocus={finalFocus} />
      {yearPlanOpen && (
        <YearPlanDialog onClose={() => setYearPlanOpen(false)} onAuthLost={authLost} />
      )}
    </>
  );
}
