'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toVnDate, ts24EffectiveTemplate, type Ts24Pick, type Ts24Settings } from '@ts24-htkh/shared';
import { LoadError } from '../../../components/LoadError';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { PageHead } from '../../../components/PageHead';
import { PageSkeleton } from '../../../components/shell/PageSkeleton';
import { ApiError, apiClient } from '../../../lib/api-client';
import { useCurrentUser } from '../../../lib/current-user';
import { errorMessage } from '../../../lib/errors';
import { useKpiDraft } from '../../kpi/useKpiDraft';
import { BatchActions, batchBlocked, batchCounts } from '../BatchActions';
import { BatchNotice, runningNotice } from '../BatchNotice';
import { Ts24LoginDialog } from '../Ts24LoginDialog';
import { partnerHint } from '../PartnerCell';
import { OdooSelect } from '../OdooSelect';
import { TemplateField } from '../TemplateField';
import { TemplateSummary } from '../TemplateSummary';
import { isTs24Auth } from '../ts24-errors';
import { BatchTable } from './BatchTable';
import { ImageDropZone } from './ImageDropZone';
import { useLeaveGuard } from '../useLeaveGuard';
import { useTicketBatch, type ReadyTemplate } from './useTicketBatch';

export function Ts24ImagesScreen() {
  const { me, leave } = useCurrentUser();
  const { addRows } = useKpiDraft(me.id);
  const [settings, setSettings] = useState<Ts24Settings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [date, setDate] = useState<string>(() => toVnDate(new Date()));
  const [pickType, setPickType] = useState<Ts24Pick | null>(null); // chỉ áp dụng cho đợt, không ghi Template
  const [pickTag, setPickTag] = useState<Ts24Pick | null>(null);
  const [ask, setAsk] = useState<'create' | 'stop' | 'clear' | null>(null);
  const [login, setLogin] = useState(false);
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
  // Rời trang khi hộp đăng nhập đang mở: trả false để lô kết thúc (đóng ticket, lưu nháp) thay vì treo.
  useEffect(() => () => loginDone.current?.(false), []);
  const batch = useTicketBatch({ userId: me.id, addRows, onAuth: askLogin });
  const running = batch.phase === 'run';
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
  const today = toVnDate(new Date()).replace(/-/g, '');
  const valid = batch.rows.filter((r) => r.state === 'wait').length;
  const bad = batch.rows.filter((r) => r.state === 'err').length;
  const sending = batch.rows.filter((r) => r.state === 'run').length; // số ảnh đang gửi thật, giảm khi lô hạ tải
  // Đang chạy hoặc đã có tổng kết thì khung lô (BatchNotice) nói thay.
  const status =
    batch.phase === 'lookup' ? 'Đang tra khách…' : batch.phase === 'idle' && batch.rows.length > 0 && !batch.summary ? batchCounts('ảnh', batch.rows.length, valid, 0, bad) : '';
  const { done, total } = batch.progress;

  if (!settings && !loadError && !login) return <PageSkeleton />;
  return (
    <>
      <PageHead title="Tạo từ ảnh" desc="Tạo ticket TS24 từ ảnh chụp, mỗi ảnh một ticket" />
      {loadError && <LoadError message={loadError} onRetry={retry} />}
      {tpl && !tpl.team && (
        <p role="alert" className="banner-error">
          Template ticket chưa có Team. Chọn ở <Link href="/ts24/settings?tab=ticket">Cấu hình TS24</Link>.
        </p>
      )}
      {batch.error && !batch.summary && <p role="alert" className="banner-error">{batch.error}</p>}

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
            <p className="ts24-note">Đổi Ticket Type, Tags ở đây chỉ áp dụng cho đợt ảnh này, không đổi Template.</p>
          </>
        )}
        <div className="ts24-images-head">
          <div className="ts24-row">
            <label htmlFor="ts24-date">Ngày</label>
            <input id="ts24-date" type="date" value={date} disabled={running} onChange={(e) => setDate(e.target.value)} />
          </div>
          {dateKey > today && <p className="ts24-warn">Ngày áp dụng ở tương lai — kiểm tra lại</p>}
        </div>
        <ImageDropZone disabled={running || batch.phase === 'lookup'} onFiles={(f) => void batch.addFiles(f)} />
        <BatchActions
          status={status}
          valid={valid}
          label={(n) => `Tạo ${n} ticket`}
          emptyLabel="Tạo ticket"
          emptyHint="Thả ảnh vào trước"
          hasRows={batch.rows.length > 0}
          busy={batch.phase !== 'idle'}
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
        note={`${sending} đang gửi cùng lúc`}
        onStop={() => setAsk('stop')}
        summary={batch.summary && <p>{batch.summary}</p>}
      >
        {batch.error && <p role="alert" className="banner-error">{batch.error}</p>}
      </BatchNotice>
      {batch.rows.length > 0 && <BatchTable rows={batch.rows} locked={running} onPick={batch.pickPartner} />}

      <ConfirmDialog
        open={ask === 'create'}
        title="Tạo ticket TS24?"
        message={[`Tạo ${valid} ticket, Odoo gửi email cho khách, không thu hồi được.`, partnerHint(batch.rows.map((r, i) => ({ ...r, line: i + 1 })))].filter(Boolean).join('\n')}
        confirmLabel="Tạo ticket"
        finalFocus={runningNotice}
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          setAsk(null);
          if (ready) void batch.start({ template: ready, dateKey, fullName: me.fullName });
        }}
      />
      <ConfirmDialog
        open={ask === 'stop'}
        title="Dừng tạo ticket?"
        message="Không gửi ảnh mới; ảnh đang gửi chạy nốt."
        cancelLabel="Chạy tiếp"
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
        title="Xóa danh sách ảnh?"
        message={`Xóa ${batch.rows.length} ảnh khỏi danh sách? Ticket đã tạo không bị ảnh hưởng.`}
        confirmLabel="Xóa"
        danger
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          setAsk(null);
          if (batch.phase === 'idle') batch.clear(); // như nút: không xóa khi đang chạy hay đang tra khách
        }}
      />
      <ConfirmDialog
        open={guard.href !== null}
        title="Rời trang?"
        message={`Đang tạo ${done}/${total} ticket. Rời trang sẽ dừng các ảnh chưa gửi; ticket đang gửi dở có thể đã được tạo.`}
        cancelLabel="Ở lại"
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
