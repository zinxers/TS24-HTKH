'use client';

import { KPI_DRAFT_MAX_ROWS, type KpiImportRow } from '@ts24-htkh/shared';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageHead } from '../../components/PageHead';
import { lineList } from '../../lib/line-list';
import { useConfirmAction } from '../../components/useConfirmAction';
import { useFocusNext } from '../../components/useFocusNext';
import { useCurrentUser } from '../../lib/current-user';
import { EntryRow, ENTRY_FIELDS, focusError, rowFieldId, type RowActions } from './EntryRow';
import { KpiImport } from './KpiImport';
import { SentList } from './SentList';
import { useKpiDraft } from './useKpiDraft';
import { useKpiSend } from './useKpiSend';

const ADD_ID = 'kpi-add-row';
const SEND_ID = 'kpi-send';
const ERROR_ID = 'kpi-send-error';

/** Màn hình nhập KPI: nháp tự lưu trên máy; gửi qua ConfirmDialog, lỗi hiện cạnh từng ô. */
export function KpiEntryScreen() {
  const { me, leave } = useCurrentUser();
  return <EntryBody userId={me.id} onAuthLost={() => void leave()} />;
}

function EntryBody({ userId, onAuthLost }: { userId: string; onAuthLost: () => void }) {
  const draft = useKpiDraft(userId);
  const action = useConfirmAction(onAuthLost);
  const { send, sent, progress } = useKpiSend(draft, action.ask, userId);
  const { focusNext, finalFocus } = useFocusNext();
  const { rows } = draft;
  const n = rows.length;
  const full = n >= KPI_DRAFT_MAX_ROWS;

  // Bảng dài thì câu lỗi gửi nằm ngoài tầm nhìn: hộp thoại đóng xong đưa focus tới đó (trình duyệt cuộn theo).
  useEffect(() => {
    if (action.error) focusNext(ERROR_ID);
  }, [action.error, focusNext]);
  /** Gửi hết nháp thì nút Gửi mất theo: focus về Thêm dòng. */
  const afterDialog = () => finalFocus() ?? (document.getElementById(SEND_ID) ? null : document.getElementById(ADD_ID));

  const add = () => focusNext(rowFieldId(draft.addRow(), 'ticket'));

  /** Enter ở Nội dung: sang Ticket dòng dưới; đang ở dòng cuối thì thêm dòng. */
  function enter(rowId: string) {
    const below = rows[rows.findIndex((r) => r.rowId === rowId) + 1];
    if (below) document.getElementById(rowFieldId(below.rowId, 'ticket'))?.focus();
    else if (!full) add();
  }

  function remove(rowId: string) {
    const i = rows.findIndex((r) => r.rowId === rowId);
    const row = rows[i]!;
    const drop = () => {
      const near = rows[i + 1] ?? rows[i - 1];
      focusNext(near ? rowFieldId(near.rowId, 'ticket') : ADD_ID);
      draft.removeRow(rowId);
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

  // Hàm đưa xuống EntryRow không đổi giữa các lần vẽ, nhưng luôn gọi bản mới nhất (thấy đúng `rows`).
  const latest = useRef<RowActions>(null!);
  useLayoutEffect(() => {
    latest.current = {
      onEnter: enter,
      onDuplicate: (id) => focusNext(rowFieldId(draft.duplicateRow(id), 'ticket')),
      onRemove: remove,
    };
  });
  const actions = useMemo<RowActions>(
    () => ({
      onEnter: (id) => latest.current.onEnter(id),
      onDuplicate: (id) => latest.current.onDuplicate(id),
      onRemove: (id) => latest.current.onRemove(id),
    }),
    [],
  );

  /** Thêm dòng nhập từ Excel rồi đưa con trỏ tới ô sai đầu tiên. */
  function importRows(add: KpiImportRow[], replace: boolean) {
    const added = replace ? draft.replaceRows(add) : draft.addRows(add);
    for (const r of added) {
      const field = ENTRY_FIELDS.find((f) => r.errors[f]);
      if (field) return focusNext(rowFieldId(r.rowId, field));
    }
  }

  /** Ctrl+Enter ở ô bất kỳ: Gửi, không phải Tab qua mọi dòng. Bắt ở pha capture, trước Enter của ô Nội dung. */
  function sendKey(e: KeyboardEvent) {
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.nativeEvent.isComposing || n === 0 || action.busy) return;
    e.preventDefault();
    e.stopPropagation();
    send();
  }

  const wrong = rows.flatMap((r, i) => (Object.keys(r.errors).length > 0 ? [i] : []));

  return (
    <>
      <KpiImport
        count={n}
        busy={action.busy}
        onAuthLost={onAuthLost}
        onAdd={importRows}
        finalFocus={finalFocus}
        renderHead={(actions) => (
          <PageHead title="Báo cáo KPI" desc="Nhập ticket đã xử lý và gửi báo cáo." count={`${n} dòng nháp · tự lưu trên máy này`}>
            {actions}
            <Link className="btn btn-secondary" href="/kpi/mine">
              KPI của tôi
            </Link>
          </PageHead>
        )}
      />

      {action.error && (
        <p id={ERROR_ID} tabIndex={-1} role="alert" className="banner-error">
          {action.error}
        </p>
      )}
      {wrong.length > 0 && (
        <div className="banner-error load-error">
          <span role="alert">
            {wrong.length} dòng cần sửa trước khi gửi: dòng {lineList(wrong.map((i) => i + 1))}.
          </span>
          <button className="text-btn" type="button" onClick={() => focusError(rows[wrong[0]!]!.rowId, rows[wrong[0]!]!.errors)}>
            Tới dòng {wrong[0]! + 1}
          </button>
        </div>
      )}

      <div className="table-wrap entry-wrap" onKeyDownCapture={sendKey}>
        {n === 0 ? (
          <div className="entry-empty">
            <b>Chưa có dòng nào</b>
            <p>Thêm từng dòng, dán từ Excel hoặc tải file lên. Nháp tự lưu trên máy này.</p>
          </div>
        ) : (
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
                <th scope="col" className="num">#</th>
                <th scope="col">Ticket</th>
                <th scope="col">Kênh - Tình trạng</th>
                <th scope="col">Phân loại</th>
                <th scope="col">Nội dung</th>
                <th scope="col">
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
                  full={full}
                  onChange={draft.updateRow}
                  actions={actions}
                />
              ))}
            </tbody>
          </table>
        )}
        <div className="entry-foot">
          <button id={ADD_ID} className="btn btn-secondary" type="button" disabled={full} onClick={add}>
            + Thêm dòng
          </button>
          {n > 0 && <span className="hint-line">Tối đa {KPI_DRAFT_MAX_ROWS} dòng nháp</span>}
          {n > 0 && <span className="hint-line key-hint">Enter: sang dòng dưới · Shift+Enter: xuống dòng · Ctrl+Enter: gửi</span>}
          <span className="grow" />
          {n > 0 && (
            <button
              className="text-btn"
              type="button"
              disabled={action.busy}
              onClick={() =>
                action.ask({
                  title: `Xóa ${n} dòng nháp?`,
                  message: 'Các dòng này chưa được gửi báo cáo và sẽ mất, không khôi phục được. Hãy gửi báo cáo trước nếu cần.',
                  confirmLabel: 'Xóa nháp',
                  danger: true,
                  run: async () => {
                    focusNext(ADD_ID);
                    draft.clearRows();
                  },
                })
              }
            >
              Xóa toàn bộ nháp
            </button>
          )}
          {n > 0 && (
            <button id={SEND_ID} className="btn btn-primary" type="button" disabled={action.busy} onClick={send}>
              Gửi {n} dòng
            </button>
          )}
        </div>
      </div>

      <SentList rows={sent} />
      <ConfirmDialog {...action.dialogProps} busyLabel={progress ?? undefined} finalFocus={afterDialog} />
    </>
  );
}
