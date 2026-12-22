'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ts24DraftRows, type Ts24MineTicket } from '@ts24-htkh/shared';
import { LoadError } from '../../../components/LoadError';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { PageHead } from '../../../components/PageHead';
import { PageSkeleton } from '../../../components/shell/PageSkeleton';
import { useCurrentUser } from '../../../lib/current-user';
import { useKpiDraft } from '../../kpi/useKpiDraft';
import { Ts24LoginDialog } from '../Ts24LoginDialog';
import { useLeaveGuard } from '../useLeaveGuard';
import { CloseList } from './CloseList';
import { useCloseTickets } from './useCloseTickets';

export function Ts24CloseScreen() {
  const { me } = useCurrentUser();
  const { addRows } = useKpiDraft(me.id);
  const [ask, setAsk] = useState(false);
  const [login, setLogin] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const loginDone = useRef<((ok: boolean) => void) | null>(null);
  const askLogin = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        loginDone.current = resolve;
        setLogin(true);
      }),
    [],
  );
  useEffect(() => () => loginDone.current?.(false), []); // rời trang khi hộp đăng nhập mở: để lô kết thúc thay vì treo
  const t = useCloseTickets({ onAuth: askLogin });
  const guard = useLeaveGuard(t.running);

  if (!t.mine && !t.loadError) return <PageSkeleton />;
  const open = t.mine?.items.filter((x) => x.status === 'created') ?? [];
  const done = t.mine?.items.filter((x) => x.status === 'closed') ?? [];

  function restore(x: Ts24MineTicket) {
    if (!x.draft) return;
    addRows(ts24DraftRows(x.name, x.draft, x.noiDung || x.title, x.draft.count));
    setNotice(`Đã thêm lại ${x.draft.count} dòng nháp của ${x.name} vào Báo cáo`);
  }

  return (
    <>
      <PageHead title="Đóng ticket" desc="Đóng ticket TS24 bạn đã tạo từ web" />
      {t.loadError && <LoadError message={t.loadError} onRetry={t.retry} />}
      <p className="ts24-note">
        Ticket bạn tạo từ web và chưa đóng. <b>Thêm lại dòng nháp</b> đưa lại dòng nháp của ticket vào Báo cáo (đúng số dòng lúc tạo) khi dòng nháp bị mất.
      </p>
      {(t.mine?.synced.length ?? 0) > 0 && <p role="status" className="ts24-summary">Đã đóng trên TS24: {t.mine?.synced.join(', ')}</p>}
      {t.summary && <p role="status" className="ts24-summary">{t.summary}</p>}
      {notice && <p role="status" className="ts24-summary">{notice}</p>}
      <section className="ts24-card">
        <CloseList items={open} open checked={t.checked} states={t.states} running={t.running} onToggle={t.toggle} onRestore={restore} />
        {t.mine && open.length === 0 && <p>Không có ticket nào chưa đóng.</p>}
        <button type="button" className="btn btn-primary" disabled={t.running || t.pending.length === 0} onClick={() => setAsk(true)}>
          {`Đóng ${t.pending.length} ticket`}
        </button>
      </section>
      <section className="ts24-card">
        <h2>Đã đóng trong 7 ngày gần đây</h2>
        <CloseList items={done} open={false} onRestore={restore} />
        {t.mine && done.length === 0 && <p>Chưa có ticket nào đóng trong 7 ngày gần đây.</p>}
      </section>

      <ConfirmDialog
        open={ask}
        title="Đóng ticket"
        message={`Đóng ${t.pending.length} ticket: ${t.pending.map((x) => x.name).join(', ')}. Không thu hồi được.`}
        confirmLabel="Đóng ticket"
        danger
        onCancel={() => setAsk(false)}
        onConfirm={() => {
          setAsk(false);
          setNotice(null);
          void t.closeSelected();
        }}
      />
      <ConfirmDialog
        open={guard.href !== null}
        title="Rời trang?"
        message="Đang đóng ticket. Rời trang sẽ dừng các ticket chưa gửi lệnh đóng. Vẫn rời?"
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
