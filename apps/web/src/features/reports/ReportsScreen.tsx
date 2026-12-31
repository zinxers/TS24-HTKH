'use client';

import {
  DEPT_SCOPE,
  KPI_DATA_FROM,
  deptStats,
  reportFieldsFor,
  reportPeriods,
  toVnDate,
  type IsoDate,
  type ReportNoteScope,
  type ReportPreview,
  type ReportType,
} from '@ts24-htkh/shared';
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { LoadError } from '../../components/LoadError';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageHead } from '../../components/PageHead';
import { ContentSkeleton } from '../../components/shell/PageSkeleton';
import { ApiError, apiClient } from '../../lib/api-client';
import { errorMessage } from '../accounts/labels';
import { useConfirmAction } from '../../components/useConfirmAction';
import { useFocusNext } from '../../components/useFocusNext';
import { fmtDate } from '../../lib/format';
import { useCurrentUser } from '../../lib/current-user';
import { useDirtyGuard } from '../schedule/useDirtyGuard';
import { NOTES_SAVED_ID, NotesForm } from './NotesForm';
import { ReconcilePanel } from './ReconcilePanel';
import { ReportTable } from './ReportTable';
import { saveBlob } from './saveBlob';

const TYPES: { type: ReportType; label: string }[] = [
  { type: 'WR', label: 'Tuần (WR)' },
  { type: 'MR', label: 'Tháng (MR)' },
  { type: 'QR', label: 'Quý (QR)' },
  { type: 'YR', label: 'Năm (YR)' },
];
const CONFLICT = 'Nội dung vừa được người khác sửa, vui lòng tải lại';
const PANEL = 'report-scope-panel';
const MISSING = 'Hệ thống chỉ có số liệu từ 16/11/2026. Số năm 2026 chưa đủ, cần bổ sung trong file Excel.';

/** Kỳ gần nhất đã kết thúc; YR trước 16/12/2026 chỉ có năm đang chạy. */
const defaultPeriod = (type: ReportType, today: IsoDate) => {
  const list = reportPeriods(type, today);
  return list[1] ?? list[0]!;
};

/** Chữ nền của form: bản đã lưu, hoặc chữ kỳ trước khi chưa lưu lần nào. */
const baseOf = (n?: ReportNoteScope) => n?.previous?.fields ?? n?.fields ?? {};

/** Trộn chữ mới vào bản nháp. Ô giống chữ nền thì bỏ key, để bản mới của người khác (sau 409) không bị ghi đè. */
const mergeDraft = (draft: Record<string, string> | null, changes: Record<string, string>, base: Record<string, string>) => {
  const next = { ...draft, ...changes };
  for (const k of Object.keys(changes)) if (next[k]!.trim() === (base[k] ?? '').trim()) delete next[k];
  return Object.keys(next).length ? next : null;
};

/**
 * Trang /reports. Trưởng phòng: 3 cột team + chữ 4 phạm vi (Cả phòng, từng team; YR không có Cả phòng). Quản lý: chỉ team mình.
 * Ẩn/hiện chỉ là gợi ý; API kiểm quyền.
 */
export function ReportsScreen() {
  const { me, leave } = useCurrentUser();
  const today = useMemo(() => toVnDate(new Date()), []);
  const [type, setType] = useState<ReportType>('WR');
  const [start, setStart] = useState(() => defaultPeriod('WR', today).start);
  const [scope, setScope] = useState<string>(DEPT_SCOPE);
  const [preview, setPreview] = useState<ReportPreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Chỉ các ô người dùng đã gõ của phạm vi hiện tại; ô khác lấy chữ nền mới nhất (sau 409 vẫn đúng).
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  // Lỗi hiện cạnh nút vừa bấm: Lưu ở cuối form, Tải file ở trên form, Thống kê ở mục I.
  const [errorAt, setErrorAt] = useState<'save' | 'file' | 'stats'>('file');
  const [statsNote, setStatsNote] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [recon, setRecon] = useState(false);
  const actions = useConfirmAction(() => void leave());
  const { focusNext, finalFocus } = useFocusNext();

  const isHead = me.role === 'head';
  const teams = preview?.teams.filter((t) => t !== null) ?? [];
  const tabs = [...(type === 'YR' ? [] : [DEPT_SCOPE]), ...teams.map((t) => t.id)];
  // `scope` là tab đã chọn; loại không có tab đó (YR không có Cả phòng) thì dùng tab đầu.
  const headScope = tabs.includes(scope) ? scope : (tabs[0] ?? null);
  const curScope = isHead ? headScope : (me.teamId ?? null);
  const periods = useMemo(() => reportPeriods(type, today), [type, today]);
  const period = periods.find((p) => p.start === start) ?? defaultPeriod(type, today);

  useEffect(() => {
    if (recon) return;
    let stale = false;
    setLoadError(null);
    apiClient.reports.preview(type, start).then(
      (p) => !stale && setPreview(p),
      (e: unknown) => {
        if (stale) return;
        if (e instanceof ApiError && e.status === 401) void leave();
        else {
          setPreview(null);
          setLoadError(errorMessage(e));
        }
      },
    );
    return () => {
      stale = true;
    };
  }, [me, type, start, reloadKey, leave, recon]);

  const meta = preview?.notes.scopes.find((s) => s.scope === curScope);
  const base = baseOf(meta);
  const values = { ...base, ...draft };
  const dirty = Object.entries(draft ?? {}).some(([k, v]) => v.trim() !== (base[k] ?? '').trim());
  /** Màn hình khác bản đã lưu: đã sửa, hoặc đang dùng chữ kỳ trước. */
  const unsaved = dirty || !!meta?.previous;
  const scopeName = (s: string) => (s === DEPT_SCOPE ? 'Cả phòng' : (teams.find((t) => t.id === s)?.shortName ?? ''));

  /** Có chữ chưa lưu thì hỏi trước khi bỏ. */
  const guard = (change: () => void) => {
    const fn = () => {
      actions.setError(null);
      setStatsNote(null);
      setDraft(null);
      change();
    };
    if (!dirty) return fn();
    actions.ask({
      title: 'Bỏ nội dung chưa lưu?',
      message: 'Nội dung chữ vừa gõ chưa được lưu sẽ mất.',
      confirmLabel: 'Bỏ nội dung',
      danger: true,
      run: async () => fn(),
    });
  };
  useDirtyGuard(dirty, guard);
  const pickType = (t: ReportType) =>
    (t !== type || recon) &&
    guard(() => {
      setRecon(false);
      if (t === type) return;
      setPreview(null);
      setType(t);
      setStart(defaultPeriod(t, today).start);
    });
  const pickRecon = () => !recon && guard(() => setRecon(true));
  const pickStart = (s: string) =>
    guard(() => {
      setPreview(null);
      setStart(s as typeof start);
    });
  const pickScope = (s: string) => s !== curScope && guard(() => setScope(s));

  const save = () => {
    if (!unsaved || !curScope) return;
    setErrorAt('save');
    const input = { start, scope: curScope, fields: values, expectedVersion: meta?.version ?? null };
    actions.ask({
      title: 'Lưu nội dung chữ?',
      message: `Lưu nội dung chữ ${scopeName(curScope)} của ${period.label}.`,
      confirmLabel: 'Lưu',
      run: async () => {
        try {
          const notes = await apiClient.reports.saveNotes(type, input);
          setPreview((p) => p && { ...p, notes });
          setDraft(null);
          setStatsNote(null);
          focusNext(NOTES_SAVED_ID);
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 409)) throw e;
          // Giữ bản đang gõ để người dùng chép lại; tải lại để biết version mới.
          actions.setError(CONFLICT);
          setReloadKey((k) => k + 1);
        }
      },
    });
  };

  /** Điền mục I Cả phòng vào bản nháp từ chữ đã lưu mới nhất của 3 team; không tự lưu. */
  const runStats = () => {
    setErrorAt('stats');
    actions.ask({
      title: 'Thống kê từ 3 team?',
      message: 'Các ô mục I của Cả phòng sẽ được thay bằng số liệu đã lưu của 3 team. Bấm Lưu sau đó mới ghi lại.',
      confirmLabel: 'Thống kê',
      run: async () => {
        setStatsNote(null);
        const fresh = await apiClient.reports.preview(type, start);
        const noteOf = (s: string) => fresh.notes.scopes.find((n) => n.scope === s);
        // Chỉ chữ team đã lưu; chữ nạp sẵn chưa lưu coi như trống.
        const notes = fresh.teams.flatMap((t) => (t ? [{ name: t.shortName, fields: noteOf(t.id)?.fields ?? {} }] : []));
        const { values: stats, missing } = deptStats(type, notes);
        const blank = !reportFieldsFor(type, DEPT_SCOPE).some((f) => f.section === 'I' && notes.some((n) => n.fields[f.key]?.trim()));
        setPreview(fresh);
        setDraft((d) => mergeDraft(d, stats, baseOf(noteOf(DEPT_SCOPE))));
        const lack = missing.map((m) => `${m.label} (${m.teams.join(', ')})`).join('; ');
        const parts = [
          Object.keys(stats).length > 0 && 'Đã điền mục I từ dữ liệu đã lưu của 3 team. Kiểm tra rồi bấm Lưu.',
          lack && `Chưa tính được: ${lack}. Ô trống hoặc không đúng dạng 98%, 0.2h.`,
        ];
        setStatsNote(blank ? '3 team chưa có dữ liệu mục I để thống kê.' : parts.filter(Boolean).join(' '));
      },
    });
  };

  const saveFile = async () => {
    const { blob, fileName } = await apiClient.reports.file(type, period.start);
    await saveBlob(blob, fileName);
  };

  const onDownload = () => {
    setErrorAt('file');
    if (unsaved) {
      actions.ask({
        title: 'Tải file khi chưa lưu?',
        message: 'File dùng nội dung chữ đã lưu; chữ trên màn hình chưa lưu sẽ không có trong file.',
        confirmLabel: 'Tải file',
        run: saveFile,
      });
      return;
    }
    if (downloading) return;
    actions.setError(null);
    setDownloading(true);
    saveFile()
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) void leave();
        else {
          setErrorAt('file'); // có thể đã bấm Lưu trong lúc chờ
          actions.setError(errorMessage(e));
        }
      })
      .finally(() => setDownloading(false));
  };

  const showTabs = isHead && teams.length > 0;

  // Mẫu tablist WAI-ARIA như /team: ←/→ vòng quanh, Home/End.
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.indexOf(curScope ?? '');
    const next = ({ ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 } as Record<string, number>)[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const id = tabs[(next + tabs.length) % tabs.length]!;
    pickScope(id);
    if (!dirty) document.getElementById(`scope-${id}`)?.focus();
  };

  const fileName = `${type}-TEC-${today.slice(2, 4)}${today.slice(5, 7)}${today.slice(8, 10)}.xlsx`;
  const form = curScope && preview && (
    <NotesForm
      key={`${type}-${curScope}`}
      type={type}
      fields={reportFieldsFor(type, curScope)}
      values={values}
      meta={meta}
      dirty={dirty}
      previousLabel={meta?.previous?.label}
      busy={actions.busy}
      error={errorAt === 'save' ? actions.error : null}
      onChange={(k, v) => setDraft((d) => mergeDraft(d, { [k]: v }, base))}
      onSave={save}
      stats={curScope === DEPT_SCOPE ? { onRun: runStats, note: statsNote, error: errorAt === 'stats' ? actions.error : null } : undefined}
    />
  );

  return (
    <>
      <PageHead title="Báo cáo tổng hợp" desc="Báo cáo tuần, tháng, quý, năm và đối soát KPI." count={isHead ? 'Cả phòng' : teams[0]?.shortName} />

      <div className="pick">
        <div className="chips" role="group" aria-label="Loại báo cáo">
          {TYPES.map((t) => (
            <button key={t.type} className="chip" type="button" aria-pressed={!recon && type === t.type} onClick={() => pickType(t.type)}>
              {t.label}
            </button>
          ))}
          {isHead && (
            <button className="chip" type="button" aria-pressed={recon} onClick={pickRecon}>
              Đối soát KPI
            </button>
          )}
        </div>
        {!recon && (
          <label>
            Kỳ
            <select className="kin" aria-label="Kỳ" value={period.start} onChange={(e) => pickStart(e.target.value)}>
              {periods.map((p) => (
                <option key={p.start} value={p.start}>
                  {p.label}
                  {p.running ? ' (đang chạy)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {recon && isHead && <ReconcilePanel onUnauthorized={() => void leave()} />}
      {!recon && (
        <>
          <p className="muted">
            Từ {fmtDate(period.start)} đến {fmtDate(period.end)}
          </p>
          {type === 'YR' && period.start < KPI_DATA_FROM && <p className="muted">{MISSING}</p>}

          {!isHead && !me.teamId && me.role === 'manager' && (
            <p role="alert" className="banner-error">
              Bạn chưa thuộc team nào
            </p>
          )}
          {loadError && (
            <LoadError message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />
          )}

          {!preview && !loadError && <ContentSkeleton />}
          {preview && (
            <>
              <ReportTable preview={preview} />

              <div className="dl">
                <button type="button" className="btn btn-primary" onClick={onDownload} disabled={downloading || actions.busy}>
                  Tải file xlsx
                </button>
                <span className="muted">
                  {fileName} · ký {isHead ? 'TP.' : 'PP.'} Hỗ Trợ Khách Hàng · dùng nội dung chữ đã lưu
                </span>
              </div>

              <h2 className="sec-title">Nội dung chữ</h2>
              {showTabs && (
                <div className="tabs" role="tablist" aria-label="Phạm vi" onKeyDown={onTabKey}>
                  {tabs.map((id) => (
                    <button
                      key={id}
                      id={`scope-${id}`}
                      className={id === DEPT_SCOPE ? 'chip dept' : 'chip'}
                      type="button"
                      role="tab"
                      aria-selected={curScope === id}
                      aria-controls={curScope === id ? PANEL : undefined}
                      tabIndex={curScope === id ? 0 : -1}
                      onClick={() => pickScope(id)}
                    >
                      {scopeName(id)}
                    </button>
                  ))}
                </div>
              )}
              {errorAt === 'file' && actions.error && (
                <p role="alert" className="banner-error">
                  {actions.error}
                </p>
              )}
              {showTabs ? (
                <div role="tabpanel" id={PANEL} aria-labelledby={`scope-${curScope}`}>
                  {form}
                </div>
              ) : (
                form
              )}
            </>
          )}

        </>
      )}

      <ConfirmDialog {...actions.dialogProps} finalFocus={finalFocus} />
    </>
  );
}
