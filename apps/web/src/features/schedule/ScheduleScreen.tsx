'use client';

import {
  checkSchedulePlan,
  scheduleMonthOf,
  scheduleMonthShift,
  toVnDate,
  type SchedulePlan,
  type ScheduleView,
} from '@ts24-htkh/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BusyLabel } from '../../components/BusyLabel';
import { LoadError } from '../../components/LoadError';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageHead } from '../../components/PageHead';
import { ContentSkeleton } from '../../components/shell/PageSkeleton';
import { ApiError, apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { errorMessage } from '../../lib/errors';
import { useConfirmAction } from '../../components/useConfirmAction';
import { saveBlob } from '../reports/saveBlob';
import { toggleCell } from './edit-cell';
import { HolidayPanel } from './HolidayPanel';
import { RecalcOptions, type RecalcChoice } from './RecalcOptions';
import { ScheduleLegend, ScheduleTable } from './ScheduleTable';
import { ScheduleToolbar } from './ScheduleToolbar';
import { ScheduleWarnings } from './ScheduleWarnings';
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
  // Ổn định qua các lần render để hộp thoại không tải lại số ngày lễ.
  const authLost = useMemo(() => () => void leave(), [leave]);
  const actions = useConfirmAction(() => void leave());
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
  const leaving = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onUnload);
    // Chuyển trang trong app (Link) không phát beforeunload: chặn link nội bộ, hỏi trước.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.('a[href]');
      if (!(a instanceof HTMLAnchorElement) || leaving.current) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
      if (new URL(a.href, location.href).origin !== location.origin) return;
      e.preventDefault();
      e.stopPropagation();
      actions.ask({
        title: 'Bỏ thay đổi',
        message: `Bỏ các ô đã sửa ở ${label} và rời trang?`,
        confirmLabel: 'Bỏ thay đổi',
        danger: true,
        run: async () => {
          leaving.current = true;
          a.click();
        },
      });
    };
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty, actions, label]);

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
  const shift = (n: number) => {
    const go = () => setMonth((m) => scheduleMonthShift(m, n));
    if (!dirty) return go();
    actions.ask({
      title: 'Bỏ thay đổi',
      message: `Bỏ các ô đã sửa ở ${label}?`,
      confirmLabel: 'Bỏ thay đổi',
      danger: true,
      run: async () => go(),
    });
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
    onSave: () =>
      actions.ask({
        title: 'Lưu nháp',
        message: `Lưu các ô đã sửa vào bản nháp ${label}.`,
        confirmLabel: 'Lưu nháp',
        run: async () => apply(await apiClient.schedule.saveDraft(month, edited!, version)),
      }),
    onPublish: () =>
      actions.ask({
        title: 'Công bố lịch',
        message: `Công bố lịch ${label} cho mọi người.${dirty ? ' Các ô đã sửa sẽ được lưu trước.' : ''} Còn ${warnings.length} cảnh báo.`,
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
            className="btn btn-secondary"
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
            className="btn btn-secondary"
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
        status={isHead ? view?.status : undefined}
        dirty={dirty}
        showDraft={showDraft}
        onShowDraft={isHead && view?.draft ? setShowDraft : undefined}
        edit={drafting ? edit : undefined}
        busy={busy}
      />
      {loadError && <LoadError message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />}
      {actions.error && (
        <p role="alert" className="banner-error">
          {actions.error}
        </p>
      )}
      {!view && !loadError && <ContentSkeleton />}
      <div className="sch-layout">
        <div className="sch-main">
          {view && drafting && <ScheduleWarnings warnings={warnings} plan={draft!} />}
          {view && shown && (
            <>
              <ScheduleTable
                plan={shown}
                label={label}
                holidays={view.holidays}
                onToggle={
                  drafting ? (u, w, d) => setEdited(toggleCell(draft!, u, w, d)) : undefined
                }
              />
              <ScheduleLegend />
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
            <p className="sch-empty">Tháng này chưa có lịch</p>
          )}
        </div>
        {view && isHead && <HolidayPanel month={month} onChanged={() => void reload()} />}
      </div>
      <ConfirmDialog {...actions.dialogProps} />
      {yearPlanOpen && (
        <YearPlanDialog onClose={() => setYearPlanOpen(false)} onAuthLost={authLost} />
      )}
    </>
  );
}
