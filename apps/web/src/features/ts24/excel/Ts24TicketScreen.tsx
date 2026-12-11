'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toVnDate, ts24EffectiveTemplate, type Ts24Pick, type Ts24Settings } from '@ts24-htkh/shared';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { PageHead } from '../../../components/PageHead';
import { PageSkeleton } from '../../../components/shell/PageSkeleton';
import { ApiError, apiClient } from '../../../lib/api-client';
import { useCurrentUser } from '../../../lib/current-user';
import { errorMessage } from '../../../lib/errors';
import { useKpiDraft } from '../../kpi/useKpiDraft';
import { saveBlob } from '../../reports/saveBlob';
import type { ReadyTemplate } from '../images/useTicketBatch';
import { OdooSelect } from '../OdooSelect';
import { TemplateField } from '../TemplateField';
import { TemplateSummary } from '../TemplateSummary';
import { isTs24Auth } from '../ts24-errors';
import { Ts24LoginDialog } from '../Ts24LoginDialog';
import { useLeaveGuard } from '../useLeaveGuard';
import { ExcelDropZone } from './ExcelDropZone';
import { ExcelTable } from './ExcelTable';
import { useExcelBatch } from './useExcelBatch';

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
  const [ask, setAsk] = useState<'create' | 'stop' | 'clear' | null>(null);
  const [login, setLogin] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const loginDone = useRef<((ok: boolean) => void) | null>(null);

  // Hộp đăng nhập TS24 dạng promise: lô chờ tới khi đăng nhập xong (true) hoặc Hủy (false).
  const askLogin = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        loginDone.current = resolve;
        setLogin(true);
      }),
    [],
  );
  useEffect(() => () => loginDone.current?.(false), []);
  const batch = useExcelBatch({ addRows, onAuth: askLogin });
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

  const tpl = settings && ts24EffectiveTemplate('ticket', settings.templates.ticket, settings.auto);
  const ticketType = pickType ?? tpl?.ticketType ?? null;
  const tag = pickTag ?? tpl?.tag ?? null;
  const ready = tpl && ticketType && tag && tpl.team ? ({ ...tpl, ticketType, tag } as ReadyTemplate) : null;
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.replace(/-/g, '') : '';
  const future = dateKey > toVnDate(new Date()).replace(/-/g, '');
  const valid = batch.rows.filter((r) => r.state === 'wait').length;
  const bad = batch.rows.filter((r) => r.state === 'err').length;
  const dups = batch.rows.filter((r) => r.state === 'wait' && r.dup).map((r) => r.line);
  const { done, total } = batch.progress;

  const message = [
    `Tạo ${valid} ticket trên TS24 (mỗi dòng 1 ticket)?`,
    `Ngày áp dụng: ${date.split('-').reverse().join('/')}${future ? ' — cảnh báo' : ''}.`,
    'Mỗi ticket TS24 sẽ gửi email báo đã nhận yêu cầu cho khách.',
    'Ticket sẽ được đóng ngay sau khi tạo.',
    `Mỗi ticket thêm ${count === 2 ? '2 dòng nháp (tiếp nhận + hoàn thành)' : '1 dòng nháp (chỉ hoàn thành)'} vào Báo cáo.`,
    ...(dups.length ? ['', 'Trùng MST, Kênh và Nội dung trong file (vẫn tạo):', `Dòng ${dups.join(', ')}`] : []),
  ].join('\n');

  async function downloadSample() {
    setSampleError(null);
    try {
      const { blob, fileName } = await apiClient.ts24.excelTicketTemplate();
      saveBlob(blob, fileName);
    } catch {
      setSampleError(SAMPLE_ERROR);
    }
  }

  if (!settings && !loadError && !login) return <PageSkeleton />;
  return (
    <>
      <PageHead
        group="TS24 Helpdesk"
        title="Ticket"
        desc="Mỗi dòng tạo 1 ticket trên TS24, đóng ngay sau khi tạo và thêm dòng nháp vào Báo cáo. Sheet đầu tiên, dòng 1 là tiêu đề; cột A MST, B Kênh tiếp nhận (C hoặc PI), C Nội dung hỗ trợ (tối đa 1000 ký tự); tối đa 200 dòng."
      />
      {loadError && <p role="alert" className="banner-error">{loadError}</p>}
      {tpl && !tpl.team && (
        <p role="alert" className="banner-error">
          Template ticket chưa có Team. Chọn ở <Link href="/ts24/settings?tab=ticket">Cấu hình TS24</Link>.
        </p>
      )}
      {running && (
        <div className="ts24-running" role="status">
          <span>
            ⚠ <b>Đang tạo ticket – giữ tab này mở</b> · {done}/{total}
          </span>
          <button type="button" className="btn btn-secondary" onClick={() => setAsk('stop')}>Dừng</button>
          <progress max={total} value={done} aria-label="Tiến độ" />
        </div>
      )}
      {batch.summary && <p role="status" className="ts24-summary">{batch.summary}</p>}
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
        <ExcelDropZone disabled={busy} onFile={(f) => void batch.load(f)} />
        <div className="ts24-excel-tools">
          <button type="button" className="btn btn-secondary" onClick={() => void downloadSample()}>Tải file mẫu</button>
        </div>
        {batch.phase === 'read' && <p className="muted">Đang đọc file…</p>}
        {batch.rows.length > 0 && <p className="muted">{batch.rows.length} dòng · {valid} hợp lệ · {bad} lỗi</p>}
        <div className="ts24-actions">
          <button type="button" className="btn btn-primary" disabled={busy || valid === 0 || !ready || !dateKey} onClick={() => setAsk('create')}>
            Tạo {valid} ticket
          </button>
          {batch.rows.length > 0 && (
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setAsk('clear')}>Xóa danh sách</button>
          )}
        </div>
      </section>
      {batch.rows.length > 0 && <ExcelTable rows={batch.rows} />}

      <ConfirmDialog
        open={ask === 'create'}
        title="Tạo ticket từ Excel"
        message={message}
        confirmLabel={`Tạo ${valid} ticket`}
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          setAsk(null);
          if (ready) void batch.start({ template: ready, dateKey, fullName: me.fullName, count });
        }}
      />
      <ConfirmDialog
        open={ask === 'stop'}
        title="Dừng tạo ticket?"
        message="Không gửi dòng mới; dòng đang gửi chạy nốt."
        confirmLabel="Dừng"
        danger
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          setAsk(null);
          batch.stop();
        }}
      />
      <ConfirmDialog
        open={ask === 'clear'}
        title="Xóa danh sách?"
        message={`Xóa ${batch.rows.length} dòng khỏi danh sách? Ticket đã tạo không bị ảnh hưởng.`}
        confirmLabel="Xóa"
        danger
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          setAsk(null);
          if (batch.phase === 'idle') batch.clear();
        }}
      />
      <ConfirmDialog
        open={guard.href !== null}
        title="Rời trang?"
        message={`Đang tạo ${done}/${total} ticket. Rời trang sẽ dừng các dòng chưa gửi; ticket đang gửi dở có thể đã được tạo. Vẫn rời?`}
        confirmLabel="Rời trang"
        danger
        onCancel={guard.stay}
        onConfirm={guard.leave}
      />
      <Ts24LoginDialog
        open={login}
        onDone={(ok) => {
          setLogin(false);
          loginDone.current?.(ok);
          loginDone.current = null;
        }}
      />
    </>
  );
}
