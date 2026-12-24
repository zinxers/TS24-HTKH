'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { toVnDate, ts24EffectiveTemplate, type Ts24Pick, type Ts24Settings } from '@ts24-htkh/shared';
import { LoadError } from '../../../components/LoadError';
import { PageHead } from '../../../components/PageHead';
import { PageSkeleton } from '../../../components/shell/PageSkeleton';
import { ApiError, apiClient } from '../../../lib/api-client';
import { useCurrentUser } from '../../../lib/current-user';
import { errorMessage } from '../../../lib/errors';
import { useKpiDraft } from '../../kpi/useKpiDraft';
import { saveBlob } from '../../reports/saveBlob';
import type { ReadyTemplate } from '../images/useTicketBatch';
import { BatchActions, batchBlocked, batchCounts } from '../BatchActions';
import { BatchNotice } from '../BatchNotice';
import { OdooSelect } from '../OdooSelect';
import { partnerHint } from '../PartnerCell';
import { TemplateField } from '../TemplateField';
import { TemplateSummary } from '../TemplateSummary';
import { isTs24Auth } from '../ts24-errors';
import { Ts24LoginDialog } from '../Ts24LoginDialog';
import { useLeaveGuard } from '../useLeaveGuard';
import { ExcelDialogs, type ExcelAsk } from './ExcelDialogs';
import { ExcelDropZone } from './ExcelDropZone';
import { excelCounts, excelDups } from './excel-status';
import { ExcelFilter, excelFiltered, type ExcelFilterKey } from './ExcelFilter';
import { ExcelTable } from './ExcelTable';
import { LastBatchCard } from './LastBatchCard';
import { useExcelBatch } from './useExcelBatch';
import { useLoginPrompt } from './useLoginPrompt';

const COLUMNS =
  'Sheet đầu tiên, dòng 1 là tiêu đề; cột A MST, B Kênh tiếp nhận (C hoặc PI), C Nội dung hỗ trợ (tối đa 1000 ký tự); tối đa 300 dòng.';
const SAMPLE_ERROR = 'Không tạo được file mẫu, vui lòng thử lại';

export function Ts24TicketScreen() {
  const { me, leave } = useCurrentUser();
  const { addRows } = useKpiDraft(me.id);
  const [settings, setSettings] = useState<Ts24Settings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [date, setDate] = useState<string>(() => toVnDate(new Date()));
  const [count, setCount] = useState<1 | 2>(2);
  const [pickType, setPickType] = useState<Ts24Pick | null>(null); // chỉ áp dụng cho đợt, không ghi Template
  const [pickTag, setPickTag] = useState<Ts24Pick | null>(null);
  const [ask, setAsk] = useState<ExcelAsk>(null);
  const [filter, setFilter] = useState<ExcelFilterKey | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const { open: login, ask: askLogin, done: loginDone } = useLoginPrompt();
  const batch = useExcelBatch({ userId: me.id, addRows, onAuth: askLogin });
  // Thẻ Lô trước mất sau khi nạp lại: đưa focus tới ô chọn file, ngay trên nút Tạo.
  useEffect(() => {
    if (batch.restored) document.querySelector<HTMLElement>('.ts24-drop input')?.focus();
  }, [batch.restored]);
  const running = batch.phase === 'run';
  const busy = batch.phase !== 'idle'; // đọc file hoặc đang tạo
  const guard = useLeaveGuard(running);

  const load = useCallback(async () => {
    try {
      setSettings(await apiClient.ts24.settings());
    } catch (e) {
      if (isTs24Auth(e) && (await askLogin())) return load();
      if (e instanceof ApiError && e.status === 401 && !isTs24Auth(e)) return void leave();
      setLoadError(errorMessage(e));
    }
  }, [askLogin, leave]);
  useEffect(() => {
    void load();
  }, [load]);
  const retry = () => {
    setLoadError(null);
    void load();
  };

  const tpl = settings && ts24EffectiveTemplate('ticket', settings.templates.ticket, settings.auto);
  const ticketType = pickType ?? tpl?.ticketType ?? null;
  const tag = pickTag ?? tpl?.tag ?? null;
  const ready = tpl && ticketType && tag && tpl.team ? ({ ...tpl, ticketType, tag } as ReadyTemplate) : null;
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.replace(/-/g, '') : '';
  const future = dateKey > toVnDate(new Date()).replace(/-/g, '');
  const counts = excelCounts(batch.rows);
  const { wait: valid, err: bad } = counts;
  const needLook = counts.unknown + counts.err + counts.open;
  const cut = batch.summary?.indexOf(',') ?? 0; // "Đã tạo n ticket" in đậm
  const shown = excelDups(batch.rows);
  const dups = shown.filter((r) => r.state === 'wait' && r.dup).map((r) => r.line);
  // Đang chạy hoặc đã có tổng kết thì khung lô (BatchNotice) nói thay.
  const status =
    batch.phase === 'read' ? 'Đang đọc file…' : batch.phase === 'idle' && batch.rows.length > 0 && !batch.summary ? batchCounts('dòng', batch.rows.length, valid, dups.length, bad) : '';
  const { done, total } = batch.progress;

  async function downloadSample() {
    setSampleError(null);
    try {
      const { blob, fileName } = await apiClient.ts24.excelTicketTemplate();
      await saveBlob(blob, fileName);
    } catch {
      setSampleError(SAMPLE_ERROR);
    }
  }

  if (!settings && !loadError && !login) return <PageSkeleton />;
  return (
    <>
      <PageHead
        title="Ticket"
        desc="Mỗi dòng tạo 1 ticket trên TS24, đóng ngay sau khi tạo và thêm dòng nháp vào Báo cáo."
      />
      {loadError && <LoadError message={loadError} onRetry={retry} />}
      {tpl && !tpl.team && (
        <p role="alert" className="banner-error">
          Template ticket chưa có Team. Chọn ở <Link href="/ts24/settings?tab=ticket">Cấu hình TS24</Link>.
        </p>
      )}
      {!running && !batch.summary && !batch.restored && (
        <LastBatchCard userId={me.id} onReload={batch.phase === 'idle' && batch.rows.length === 0 ? (r) => void batch.restore(r) : undefined} />
      )}
      {batch.error && <p role="alert" className="banner-error">{batch.error}</p>}
      {sampleError && <p role="alert" className="banner-error">{sampleError}</p>}

      {tpl && <TemplateSummary kind="ticket" template={tpl} />}
      <section className="ts24-card">
        {tpl && (
          <>
            <div className="ts24-pickers">
              <TemplateField id="ts24-ticket-type" label="Ticket Type" required error={ticketType ? null : 'Vui lòng chọn Ticket Type'}>
                <OdooSelect id="ts24-ticket-type" field="ticketType" value={ticketType} onChange={setPickType} onAuthLost={() => void askLogin()} invalid={!ticketType} disabled={running} />
              </TemplateField>
              <TemplateField id="ts24-tag" label="Tags" required error={tag ? null : 'Vui lòng chọn Tags'}>
                <OdooSelect id="ts24-tag" field="tag" value={tag} onChange={setPickTag} onAuthLost={() => void askLogin()} invalid={!tag} disabled={running} />
              </TemplateField>
            </div>
            <p className="ts24-note">Đổi Ticket Type, Tags ở đây chỉ áp dụng cho đợt này, không đổi Template.</p>
          </>
        )}
        <div className="ts24-images-head">
          <div className="ts24-row">
            <label htmlFor="ts24-date">Ngày áp dụng</label>
            <input id="ts24-date" type="date" value={date} disabled={running} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="ts24-row">
            <label htmlFor="ts24-count">Dòng nháp mỗi ticket</label>
            <select id="ts24-count" value={count} disabled={running} onChange={(e) => setCount(e.target.value === '1' ? 1 : 2)}>
              <option value="2">2 dòng (tiếp nhận + hoàn thành)</option>
              <option value="1">1 dòng (chỉ hoàn thành)</option>
            </select>
          </div>
        </div>
        <p className="ts24-note">Ngày trong tiêu đề và log note của cả đợt</p>
        {future && <p className="ts24-warn">Ngày áp dụng ở tương lai — kiểm tra lại</p>}
        <ExcelDropZone columns={COLUMNS} disabled={busy} onFile={(f) => void batch.load(f)} />
        <div className="ts24-excel-tools">
          <button type="button" className="btn btn-secondary" onClick={() => void downloadSample()}>Tải file mẫu</button>
        </div>
        <BatchActions
          status={status}
          valid={valid}
          label={(n) => `Tạo ${n} ticket`}
          emptyLabel="Tạo ticket"
          emptyHint="Nạp file Excel trước"
          hasRows={batch.rows.length > 0}
          busy={busy}
          blocked={batchBlocked(tpl, !!ticketType && !!tag, !!dateKey)}
          onCreate={() => setAsk('create')}
          onClear={() => setAsk('clear')}
        />
      </section>
      <BatchNotice
        running={running}
        label="Đang tạo ticket, giữ tab này mở"
        done={done}
        total={total}
        onStop={() => setAsk('stop')}
        summary={
          batch.summary && (
            <p>
              <b>{batch.summary.slice(0, cut)}</b>
              {batch.summary.slice(cut)}
              {needLook > 0 && ` Còn ${needLook} dòng cần xem.`}
            </p>
          )
        }
      >
        <ExcelFilter rows={batch.rows} value={filter} onChange={setFilter} />
      </BatchNotice>
      {batch.rows.length > 0 && <ExcelTable rows={batch.summary ? excelFiltered(shown, filter) : shown} locked={running} onPick={batch.pickPartner} />}

      <ExcelDialogs
        ask={ask}
        close={() => setAsk(null)}
        valid={valid}
        bad={bad}
        rowCount={batch.rows.length}
        date={date}
        future={future}
        count={count}
        dups={dups}
        partnerHint={partnerHint(batch.rows)}
        progress={batch.progress}
        leaveOpen={guard.href !== null}
        onStay={guard.stay}
        onLeave={guard.leave}
        onCreate={() => {
          setFilter(null);
          if (ready) void batch.start({ template: ready, dateKey, fullName: me.fullName, count });
        }}
        onDropDups={batch.dropDups}
        onStop={batch.stop}
        onClear={() => {
          if (batch.phase === 'idle') batch.clear();
        }}
      />
      <Ts24LoginDialog open={login} onDone={loginDone} />
    </>
  );
}
