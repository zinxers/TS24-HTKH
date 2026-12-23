'use client';

import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  running: boolean;
  label: string;
  done: number;
  total: number;
  onStop: () => void;
  /** Câu tổng kết; null khi chưa có lô nào xong. */
  summary: ReactNode | null;
  /** Chữ thêm sau bộ đếm lúc chạy. */
  note?: string;
  /** Thao tác trên kết quả (vd chip lọc), chỉ hiện khi đã xong. */
  children?: ReactNode;
}

/** Khung đang chạy, để hộp xác nhận tạo lô đóng xong thì focus vào (ConfirmDialog `finalFocus`). */
export const runningNotice = () => document.querySelector<HTMLElement>('.ts24-running');

/**
 * Một khung cho cả lúc chạy và lúc xong lô TS24. `role="status"` chỉ chứa nhãn hoặc tổng kết,
 * nên trình đọc màn hình nói đúng hai lần, không đọc bộ đếm.
 */
export function BatchNotice({ running, label, done, total, onStop, summary, note, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const was = useRef(running);

  useEffect(() => {
    if (was.current === running) return;
    was.current = running;
    const frame = ref.current!;
    // Xong lô: nút Dừng đang có focus vừa bị gỡ (về body). Đang làm việc ở chỗ khác thì không giật con trỏ.
    if (running || document.activeElement === document.body || frame.contains(document.activeElement)) {
      frame.focus({ preventScroll: true });
      frame.scrollIntoView({ block: 'start' }); // khung nằm ngay trên bảng: đưa cả hai vào tầm nhìn
    }
  }, [running]);

  return (
    <div ref={ref} tabIndex={-1} className={running ? 'ts24-running' : summary ? 'ts24-result' : undefined}>
      <div role="status">{running ? <b>{label}</b> : summary}</div>
      {running && (
        <>
          <span>
            · {done}/{total}
            {note && ` · ${note}`}
          </span>
          <button type="button" className="btn btn-secondary" onClick={onStop}>
            Dừng
          </button>
          <progress max={total} value={done} aria-label="Tiến độ" />
        </>
      )}
      {!running && summary && children}
    </div>
  );
}
