'use client';

import { KPI_EXCEL_MAX_BYTES, KPI_DRAFT_MAX_ROWS, kpiImportRows, parsePastedTable, type KpiImportRow } from '@ts24-htkh/shared';
import { useRef, useState, type ReactNode } from 'react';
import { BusyLabel } from '../../components/BusyLabel';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ApiError, apiClient } from '../../lib/api-client';
import { saveBlob } from '../reports/saveBlob';

interface Props {
  /** Số dòng nháp hiện có. */
  count: number;
  /** Đang gửi: khóa mọi nút để không đổi nháp giữa chừng. */
  busy: boolean;
  onAdd: (rows: KpiImportRow[], replace: boolean) => void;
  onAuthLost: () => void;
  /** Chỗ nhận focus khi hộp Cộng dồn / Thay mới đóng. */
  finalFocus?: () => HTMLElement | null;
  /** Cho màn hình đặt các nút vào PageHead; không có thì tự bọc `.page-actions`. */
  renderHead?: (actions: ReactNode) => ReactNode;
}

interface Pending {
  rows: KpiImportRow[];
  unmatched: number;
  source: string;
  replacing: boolean;
}

const MAX_MSG = `Bản nháp tối đa ${KPI_DRAFT_MAX_ROWS} dòng`;

/** Dán từ Excel / upload .xlsx / tải file mẫu: chỉ thêm vào nháp máy, chưa gửi gì lên server. */
export function KpiImport({ count, busy, onAdd, onAuthLost, finalFocus, renderHead }: Props) {
  const [panel, setPanel] = useState(false);
  const [text, setText] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const locked = busy || loading;

  function finish(p: Pending, replace: boolean) {
    if (!replace && count + p.rows.length > KPI_DRAFT_MAX_ROWS) {
      setPending(null);
      return setError(MAX_MSG);
    }
    onAdd(p.rows, replace);
    const miss = p.unmatched > 0 ? ` · ${p.unmatched} dòng kênh hoặc phân loại không khớp, để trống cho bạn chọn` : '';
    setStatus(`Đã thêm ${p.rows.length} dòng từ ${p.source}${miss}`);
    setPending(null);
    setPanel(false);
    setText('');
  }

  function offer(rows: KpiImportRow[], unmatched: number, source: string) {
    setError(null);
    setStatus(null);
    if (rows.length === 0) return setError('Không có dòng dữ liệu để thêm');
    if (rows.length > KPI_DRAFT_MAX_ROWS) return setError(MAX_MSG);
    const p = { rows, unmatched, source, replacing: false };
    if (count === 0) finish(p, false);
    else setPending(p);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setStatus(null);
    if (file.size > KPI_EXCEL_MAX_BYTES) return setError('File quá lớn (tối đa 4 MB)');
    setLoading(true);
    try {
      const { rows, unmatched } = await apiClient.kpi.readExcel(file);
      offer(rows, unmatched, file.name);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onAuthLost();
      else setError(e instanceof ApiError ? e.message : 'Lỗi hệ thống, vui lòng thử lại');
    } finally {
      setLoading(false);
    }
  }

  async function template() {
    setError(null);
    try {
      const { blob, fileName } = await apiClient.kpi.excelTemplate();
      await saveBlob(blob, fileName);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onAuthLost();
      else setError(e instanceof ApiError ? e.message : 'Không tải được file mẫu');
    }
  }

  const actions = (
    <>
      <button className="btn btn-secondary" type="button" aria-expanded={panel} disabled={locked} onClick={() => setPanel((v) => !v)}>
        Dán từ Excel
      </button>
      <button className="btn btn-secondary" type="button" disabled={locked} aria-busy={loading} onClick={() => fileRef.current?.click()}>
        <BusyLabel busy={loading} label="Upload file" busyLabel="Đang đọc file…" />
      </button>
      <input
        ref={fileRef}
        type="file"
        hidden
        accept=".xlsx"
        aria-label="Chọn file Excel"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // cho chọn lại đúng file đó
          void onFile(file);
        }}
      />
      <button className="text-btn" type="button" disabled={locked} onClick={() => void template()}>
        Tải file mẫu
      </button>
    </>
  );

  return (
    <>
      {renderHead ? renderHead(actions) : <div className="page-actions">{actions}</div>}
      {panel && (
        <div className="import-panel">
          <textarea
            className="import-text"
            rows={5}
            value={text}
            placeholder="Dán các dòng đã chép từ Excel: Ticket, Kênh - Tình trạng, Phân loại, Nội dung"
            aria-label="Dữ liệu dán từ Excel"
            onChange={(e) => setText(e.target.value)}
          />
          <div className="import-btns">
            <button className="btn btn-secondary" type="button" onClick={() => setPanel(false)}>
              Hủy
            </button>
            <button
              className="btn btn-primary"
              type="button"
              disabled={locked}
              onClick={() => {
                const { rows, unmatched } = kpiImportRows(parsePastedTable(text));
                offer(rows, unmatched, 'Excel');
              }}
            >
              Thêm vào bảng
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="banner-error">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="import-status">
          {status}
        </p>
      )}
      <ConfirmDialog
        open={pending !== null}
        finalFocus={finalFocus}
        busy={busy}
        danger={pending?.replacing}
        title={pending?.replacing ? `Xóa ${count} dòng chưa gửi và thay mới?` : `Thêm ${pending?.rows.length ?? 0} dòng?`}
        message={
          pending?.replacing
            ? 'Các dòng nháp hiện có sẽ bị xóa, không hoàn tác được.'
            : `Bản nháp đang có ${count} dòng chưa gửi. Cộng dồn vào cuối hay thay mới?`
        }
        confirmLabel={pending?.replacing ? 'Thay mới' : 'Cộng dồn'}
        altLabel={pending?.replacing ? undefined : 'Thay mới'}
        onAlt={() => setPending((p) => p && { ...p, replacing: true })}
        onConfirm={() => pending && finish(pending, pending.replacing)}
        onCancel={() => setPending(null)}
      />
    </>
  );
}
