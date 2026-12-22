'use client';

import { KPI_DRAFT_MAX_ROWS, MAX_ROWS_PER_SUBMIT, type KpiRowResult } from '@ts24-htkh/shared';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageHead } from '../../components/PageHead';
import { ApiError, apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { useConfirmAction } from '../../components/useConfirmAction';
import { useFocusNext } from '../../components/useFocusNext';
import { useCurrentUser } from '../../lib/current-user';
import { EntryRow, rowFieldId } from './EntryRow';
import { KpiImport } from './KpiImport';
import { chunk } from './submit-batches';
import { toInput, useKpiDraft, type DraftRow } from './useKpiDraft';

interface SentRow {
  rowId: string;
  ticket: string;
  kenh: string;
  phanLoai: string;
  noiDung: string;
  when: string;
}

const ADD_ID = 'kpi-add-row';

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false });

/** Màn hình nhập KPI: nháp tự lưu trên máy; gửi qua ConfirmDialog, lỗi hiện cạnh từng ô. */
export function KpiEntryScreen() {
  const { me, leave } = useCurrentUser();
  return <EntryBody userId={me.id} onAuthLost={() => void leave()} />;
}

function EntryBody({ userId, onAuthLost }: { userId: string; onAuthLost: () => void }) {
  const draft = useKpiDraft(userId);
  const action = useConfirmAction(onAuthLost);
  const [sent, setSent] = useState<SentRow[]>([]);
  const [failed, setFailed] = useState(0);
  const [progress, setProgress] = useState<string | null>(null);
  const { focusNext, finalFocus } = useFocusNext();
  const { rows } = draft;
  const n = rows.length;
  const full = n >= KPI_DRAFT_MAX_ROWS;

  const add = () => focusNext(rowFieldId(draft.addRow(), 'ticket'));

  /** Enter ở Nội dung: sang Ticket dòng dưới; đang ở dòng cuối thì thêm dòng. */
  function enter(i: number) {
    const below = rows[i + 1];
    if (below) document.getElementById(rowFieldId(below.rowId, 'ticket'))?.focus();
    else if (!full) add();
  }

  function remove(row: DraftRow, i: number) {
    const drop = () => {
      const near = rows[i + 1] ?? rows[i - 1];
      focusNext(near ? rowFieldId(near.rowId, 'ticket') : ADD_ID);
      draft.removeRow(row.rowId);
    };
    const filled = [row.ticket, row.noiDung, row.kenh, row.phanLoai].map((s) => s.trim()).filter(Boolean);
    if (filled.length === 0) return drop();
    const what = filled.slice(0, 2).join(' · ');
    action.ask({
      title: `Xóa dòng ${i + 1}?`,
      message: `${what.length > 120 ? `${what.slice(0, 120)}…` : what}. Dòng này chưa gửi và không khôi phục được.`,
      confirmLabel: 'Xóa dòng',
      danger: true,
      run: async () => drop(),
    });
  }

  function send() {
    const snapshot = rows;
    const batches = chunk(snapshot, MAX_ROWS_PER_SUBMIT);
    const k = batches.length;
    const split = k > 1 ? ` Gửi thành ${k} lượt, mỗi lượt tối đa ${MAX_ROWS_PER_SUBMIT} dòng.` : '';
    action.ask({
      title: `Gửi ${n} dòng?`,
      message: `Dòng hợp lệ được ghi nhận vào KPI của bạn. Dòng lỗi ở lại để sửa.${split}`,
      confirmLabel: 'Gửi',
      run: async () => {
        setFailed(0);
        let x = 0;
        let i = 0;
        try {
          for (const [idx, batch] of batches.entries()) {
            i = idx;
            setProgress(`Đang gửi lượt ${idx + 1}/${k}`);
            const { createdAt, results } = await apiClient.kpi.submit(batch.map(toInput));
            draft.applyResults(results);
            setFailed((f) => f + results.filter((r: KpiRowResult) => r.status === 'error').length);
            const done = batch.filter((r) => results.some((y) => y.rowId === r.rowId && y.status === 'ok'));
            setSent((prev) => [...done.map((r) => ({ ...toInput(r), when: hhmm(createdAt) })).reverse(), ...prev]);
            x += done.length;
          }
        } catch (e) {
          if ((e instanceof ApiError && e.status === 401) || i === 0) throw e;
          const api = e instanceof ApiError ? e : null;
          throw new ApiError(api?.code ?? 'PARTIAL', api?.status ?? 0, `Đã gửi ${x}/${n} dòng. ${errorMessage(e)}. Bấm Gửi để gửi tiếp.`);
        } finally {
          setProgress(null);
        }
      },
    });
  }

  const banner = action.error ?? (failed > 0 ? `${failed} dòng chưa gửi được. Sửa lỗi rồi gửi lại.` : null);

  return (
    <>
      <KpiImport
        count={n}
        busy={action.busy}
        onAuthLost={onAuthLost}
        onAdd={(add, replace) => (replace ? draft.replaceRows(add) : draft.addRows(add))}
        renderHead={(actions) => (
          <PageHead title="Báo cáo KPI" desc="Nhập ticket đã xử lý và gửi báo cáo." count={`${n} dòng nháp · tự lưu trên máy này`}>
            {actions}
            <Link className="btn btn-secondary" href="/kpi/mine">
              KPI của tôi
            </Link>
          </PageHead>
        )}
      />

      <div className="table-wrap entry-wrap">
        <table className="entry-table" aria-label="Dòng nháp KPI">
          <colgroup>
            <col className="c-no" />
            <col className="c-ticket" />
            <col className="c-kenh" />
            <col className="c-loai" />
            <col className="c-nd" />
            <col className="c-x" />
          </colgroup>
          <thead>
            <tr>
              <th className="num">#</th>
              <th>Ticket</th>
              <th>Kênh - Tình trạng</th>
              <th>Phân loại</th>
              <th>Nội dung</th>
              <th>
                <span className="visually-hidden">Thao tác</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <EntryRow
                key={r.rowId}
                row={r}
                index={i + 1}
                draft={draft}
                full={full}
                onEnter={() => enter(i)}
                onDuplicate={() => focusNext(rowFieldId(draft.duplicateRow(r.rowId), 'ticket'))}
                onRemove={() => remove(r, i)}
              />
            ))}
          </tbody>
        </table>
        <div className="entry-foot">
          <button id={ADD_ID} className="btn btn-secondary" type="button" disabled={full} onClick={add}>
            + Thêm dòng
          </button>
          <button
            className="btn btn-secondary"
            type="button"
            disabled={n === 0 || action.busy}
            onClick={() =>
              action.ask({
                title: `Xóa ${n} dòng nháp?`,
                message: 'Các dòng này chưa được gửi báo cáo và sẽ mất, không khôi phục được. Hãy gửi báo cáo trước nếu cần.',
                confirmLabel: 'Xóa nháp',
                danger: true,
                run: async () => {
                  setFailed(0);
                  draft.clearRows();
                },
              })
            }
          >
            Xóa toàn bộ nháp
          </button>
          <span className="hint-line">Nháp tối đa 1000 dòng · gửi tự chia lượt 300 dòng · thêm dòng không hỏi xác nhận</span>
          <button className="btn btn-primary" type="button" disabled={n === 0 || action.busy} onClick={send}>
            Gửi {n} dòng
          </button>
        </div>
      </div>

      {banner && (
        <p role="alert" className="banner-error">
          {banner}
        </p>
      )}

      {sent.length > 0 && (
        <>
          <h2 className="sec-title">Vừa gửi</h2>
          <div className="sent">
            {sent.map((s) => (
              <div className="sent-row" key={s.rowId}>
                <span className="tick" aria-hidden="true">
                  ✓
                </span>
                <span className="main">
                  <b>{s.ticket}</b> · {s.kenh}
                </span>
                <span className="when">{s.when}</span>
                <span className="meta">
                  {s.phanLoai} · {s.noiDung}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      <ConfirmDialog {...action.dialogProps} busyLabel={progress ?? undefined} finalFocus={finalFocus} />
    </>
  );
}
