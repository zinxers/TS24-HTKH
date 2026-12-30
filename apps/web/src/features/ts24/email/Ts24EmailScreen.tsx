'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ts24EffectiveTemplate, type Ts24Pick, type Ts24Settings } from '@ts24-htkh/shared';
import { LoadError } from '../../../components/LoadError';
import { PageHead } from '../../../components/PageHead';
import { PageSkeleton } from '../../../components/shell/PageSkeleton';
import { ApiError, apiClient } from '../../../lib/api-client';
import { useCurrentUser } from '../../../lib/current-user';
import { errorMessage } from '../../../lib/errors';
import { useKpiDraft } from '../../kpi/useKpiDraft';
import { saveBlob } from '../../reports/saveBlob';
import { ExcelDropZone } from '../excel/ExcelDropZone';
import { useLoginPrompt } from '../excel/useLoginPrompt';
import type { ReadyTemplate } from '../images/useTicketBatch';
import { BatchActions, batchBlocked, batchCounts } from '../BatchActions';
import { BatchNotice } from '../BatchNotice';
import { OdooSelect } from '../OdooSelect';
import { TemplateField } from '../TemplateField';
import { TemplateSummary } from '../TemplateSummary';
import { isTs24Auth } from '../ts24-errors';
import { Ts24LoginDialog } from '../Ts24LoginDialog';
import { useLeaveGuard } from '../useLeaveGuard';
import { EmailDialogs, type EmailAsk } from './EmailDialogs';
import { EmailTable } from './EmailTable';
import { useEmailBatch } from './useEmailBatch';

const SAMPLE_ERROR = 'Không tạo được file mẫu, vui lòng thử lại';
const COLUMNS =
  'Sheet đầu tiên, dòng 1 là tiêu đề; cột A MST, B Email nhận, C Tiêu đề (tối đa 200 ký tự), D Nội dung email thông báo (tối đa 10000 ký tự); tối đa 300 dòng.';
const DESC =
  'Mỗi dòng tạo 1 ticket trên TS24, gửi mail thông báo cho khách, đóng ticket và thêm 1 dòng nháp vào Báo cáo. Email chưa có trong liên hệ của MST trên TS24 thì web tạo liên hệ mới (tên là email) thuộc công ty có MST đó. Tiêu đề mail khách nhận do TS24 đặt (Re: TICKET/…); Tiêu đề trong file là tiêu đề ticket và dòng đầu in đậm của mail.';

export function Ts24EmailScreen() {
  const { me, leave } = useCurrentUser();
  const { addRows } = useKpiDraft(me.id);
  const [settings, setSettings] = useState<Ts24Settings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pickType, setPickType] = useState<Ts24Pick | null>(null); // chỉ áp dụng cho đợt, không ghi Template
  const [pickTag, setPickTag] = useState<Ts24Pick | null>(null);
  const [ask, setAsk] = useState<EmailAsk>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const { open: login, ask: askLogin, done: loginDone } = useLoginPrompt();
  const batch = useEmailBatch({ userId: me.id, addRows, onAuth: askLogin });
  const running = batch.phase === 'run';
  const busy = batch.phase !== 'idle';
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

  const tpl = settings && ts24EffectiveTemplate('email', settings.templates.email, settings.auto);
  const incomplete = !!tpl && !(tpl.ticketType && tpl.team && tpl.tag);
  const ticketType = pickType ?? tpl?.ticketType ?? null;
  const tag = pickTag ?? tpl?.tag ?? null;
  const ready = tpl && ticketType && tag && tpl.team ? ({ ...tpl, ticketType, tag } as ReadyTemplate) : null;
  const waiting = batch.rows.filter((r) => r.state === 'wait');
  const bad = batch.rows.filter((r) => r.state === 'err').length;
  const dups = waiting.filter((r) => r.dup).map((r) => ({ line: r.line, dup: r.dup! }));
  const maybeSent = waiting.filter((r) => r.maybeSent).map((r) => r.line);
  const fresh = new Set(waiting.filter((r) => r.newContact).map((r) => `${r.mst}|${r.email.toLowerCase()}`)).size;
  // Đang chạy hoặc đã có tổng kết thì khung lô (BatchNotice) nói thay.
  const status =
    batch.phase === 'read' ? 'Đang đọc file…' : batch.phase === 'idle' && batch.rows.length > 0 && !batch.summary ? batchCounts('dòng', batch.rows.length, waiting.length, dups.length, bad) : '';
  const { done, total } = batch.progress;

  async function downloadSample() {
    setSampleError(null);
    try {
      const { blob, fileName } = await apiClient.ts24.excelEmailTemplate();
      await saveBlob(blob, fileName);
    } catch {
      setSampleError(SAMPLE_ERROR);
    }
  }

  if (!settings && !loadError && !login) return <PageSkeleton />;
  return (
    <>
      <PageHead title="Gửi email thông báo từ Excel" desc={DESC} />
      {loadError && <LoadError message={loadError} onRetry={retry} />}
      {incomplete && (
        <p role="alert" className="banner-error">
          Vui lòng lưu Template Email thông báo (Ticket Type, Team, Tags) trước khi gửi email{' '}
          <Link className="btn btn-secondary" href="/ts24/settings?tab=email">Sửa template</Link>
        </p>
      )}
      {batch.error && <p role="alert" className="banner-error">{batch.error}</p>}
      {sampleError && <p role="alert" className="banner-error">{sampleError}</p>}

      {tpl && !incomplete && <TemplateSummary kind="email" template={tpl} />}
      {tpl && !incomplete && (
        <section className="ts24-card">
          <div className="ts24-pickers">
            <TemplateField id="ts24-ticket-type" label="Ticket Type" required error={ticketType ? null : 'Vui lòng chọn Ticket Type'}>
              <OdooSelect id="ts24-ticket-type" field="ticketType" value={ticketType} onChange={setPickType} onAuthLost={() => void askLogin()} invalid={!ticketType} disabled={running} />
            </TemplateField>
            <TemplateField id="ts24-tag" label="Tags" required error={tag ? null : 'Vui lòng chọn Tags'}>
              <OdooSelect id="ts24-tag" field="tag" value={tag} onChange={setPickTag} onAuthLost={() => void askLogin()} invalid={!tag} disabled={running} />
            </TemplateField>
          </div>
          <p className="ts24-note">Đổi Ticket Type, Tags ở đây chỉ áp dụng cho đợt này, không đổi Template.</p>
          <ExcelDropZone columns={COLUMNS} disabled={busy} onFile={(f) => void batch.load(f)} />
          <div className="ts24-excel-tools">
            <button type="button" className="btn btn-secondary" onClick={() => void downloadSample()}>Tải file mẫu</button>
          </div>
          <BatchActions
            status={status}
            valid={waiting.length}
            label={(n) => `Tạo và gửi ${n} email`}
            emptyLabel="Tạo và gửi email"
            emptyHint="Nạp file Excel trước"
            hasRows={batch.rows.length > 0}
            busy={busy}
            blocked={batchBlocked(tpl, !!ticketType && !!tag)}
            onCreate={() => setAsk('create')}
            onClear={() => setAsk('clear')}
          />
        </section>
      )}
      <BatchNotice
        running={running}
        label="Đang gửi email, giữ tab này mở"
        done={done}
        total={total}
        onStop={() => setAsk('stop')}
        summary={batch.summary && <p>{batch.summary}</p>}
      />
      {batch.rows.length > 0 && <EmailTable rows={batch.rows} />}

      <EmailDialogs
        ask={ask}
        close={() => setAsk(null)}
        valid={waiting.length}
        fresh={fresh}
        rowCount={batch.rows.length}
        dups={dups}
        maybeSent={maybeSent}
        progress={batch.progress}
        leaveOpen={guard.href !== null}
        onStay={guard.stay}
        onLeave={guard.leave}
        onCreate={() => {
          if (ready) void batch.start({ template: ready, ticketType: ready.ticketType, tag: ready.tag });
        }}
        onStop={batch.stop}
        onClear={() => {
          if (batch.phase === 'idle') batch.clear();
        }}
      />
      <Ts24LoginDialog open={login} onDone={loginDone} />
    </>
  );
}
