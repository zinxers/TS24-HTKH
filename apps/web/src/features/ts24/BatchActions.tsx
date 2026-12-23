import { useId } from 'react';

interface Props {
  /** Câu đang đọc file hoặc tra khách, hay câu đếm dòng; rỗng khi không có gì để nói. */
  status: string;
  /** Số dòng sẽ gửi. */
  valid: number;
  label: (n: number) => string;
  /** Chữ trên nút khi không có dòng nào để gửi. */
  emptyLabel: string;
  /** Việc phải làm trước khi danh sách trống. */
  emptyHint: string;
  hasRows: boolean;
  busy: boolean;
  ready: boolean;
  onCreate: () => void;
  onClear: () => void;
}

/** "n dòng · x hợp lệ (k trùng) · y lỗi": dòng trùng vẫn gửi nên nằm trong số hợp lệ. */
export const batchCounts = (unit: string, total: number, valid: number, dups: number, bad: number) =>
  `${total} ${unit} · ${valid} hợp lệ${dups ? ` (${dups} trùng)` : ''} · ${bad} lỗi`;

/** Câu trạng thái danh sách và hai nút của ba màn lô TS24 (Ticket, Email, Ảnh). */
export function BatchActions({ status, valid, label, emptyLabel, emptyHint, hasRows, busy, ready, onCreate, onClear }: Props) {
  const hintId = useId();
  return (
    <>
      <p role="status" className="muted">{status}</p>
      <div className="ts24-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || valid === 0 || !ready}
          aria-describedby={hasRows ? undefined : hintId}
          onClick={onCreate}
        >
          {valid > 0 ? label(valid) : emptyLabel}
        </button>
        {hasRows ? (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClear}>Xóa danh sách</button>
        ) : (
          <span id={hintId} className="muted">{emptyHint}</span>
        )}
      </div>
    </>
  );
}
