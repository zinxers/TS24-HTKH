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
  /** Lý do chưa gửi được, hiện cạnh nút; null = đủ điều kiện. */
  blocked: string | null;
  onCreate: () => void;
  onClear: () => void;
}

/** Điều kiện đầu tiên còn thiếu để tạo ticket, theo thứ tự trên màn hình. */
export function batchBlocked(tpl: { team: unknown } | null, picked: boolean, dateOk = true): string | null {
  if (!tpl) return 'Chưa đọc được Template từ TS24. Bấm Thử lại ở đầu trang để đăng nhập hoặc tải lại.';
  if (!tpl.team) return 'Template chưa có Team, chọn ở Cấu hình TS24.';
  if (!picked) return 'Chọn Ticket Type và Tags trước.';
  return dateOk ? null : 'Chọn ngày trước.';
}

/** "n dòng · x hợp lệ (k trùng) · y lỗi": dòng trùng vẫn gửi nên nằm trong số hợp lệ. */
export const batchCounts = (unit: string, total: number, valid: number, dups: number, bad: number) =>
  `${total} ${unit} · ${valid} hợp lệ${dups ? ` (${dups} trùng)` : ''} · ${bad} lỗi`;

/** Câu trạng thái danh sách và hai nút của ba màn lô TS24 (Ticket, Email, Ảnh). */
export function BatchActions({ status, valid, label, emptyLabel, emptyHint, hasRows, busy, blocked, onCreate, onClear }: Props) {
  const hintId = useId();
  const hint = blocked ?? (hasRows ? null : emptyHint);
  return (
    <>
      <p role="status" className="muted">{status}</p>
      <div className="ts24-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || valid === 0 || blocked !== null}
          aria-describedby={hint ? hintId : undefined}
          onClick={onCreate}
        >
          {valid > 0 ? label(valid) : emptyLabel}
        </button>
        {hasRows && (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClear}>Xóa danh sách</button>
        )}
        {hint && <span id={hintId} className="muted">{hint}</span>}
      </div>
    </>
  );
}
