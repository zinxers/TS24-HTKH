'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { animateOut } from './animate-out';
import { BusyLabel } from './BusyLabel';
import { DialogClose } from './DialogClose';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  /** Chữ trên nút hủy; mặc định "Hủy". */
  cancelLabel?: string;
  /** Câu quan trọng nhất, đặt trên lời nhắn, nền vàng. */
  highlight?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** Phần tử nhận focus khi hộp thoại đóng; trả về null thì về nút đã mở. */
  finalFocus?: () => HTMLElement | null;
  /** Nút phụ giữa Hủy và nút chính (vd "Thay mới"); chỉ vẽ khi có `altLabel`. */
  altLabel?: string;
  onAlt?: () => void;
  /** Chữ trên nút xác nhận lúc đang xử lý; mặc định "Đang xử lý…". */
  busyLabel?: string;
  /** Nội dung thêm giữa tiêu đề và lời nhắn (ví dụ lựa chọn). */
  children?: ReactNode;
}

/** Hộp thoại xác nhận cho mọi thao tác thay đổi dữ liệu. Esc = Hủy; mở ra thì focus nút Hủy. Đóng có animation. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const [mounted, setMounted] = useState(props.open);
  const onExited = useCallback(() => setMounted(false), []);
  // Giữ nội dung lần mở cuối để lúc animation đóng không bị trống chữ.
  const last = useRef(props);
  if (props.open) last.current = props;
  if (props.open && !mounted) setMounted(true);
  if (!mounted) return null;
  return <OpenDialog {...last.current} open={props.open} onExited={onExited} />;
}

function OpenDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Hủy',
  highlight,
  danger,
  busy,
  busyLabel = 'Đang xử lý…',
  onConfirm,
  onCancel,
  altLabel,
  onAlt,
  finalFocus,
  onExited,
  children,
}: ConfirmDialogProps & { onExited: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const keyId = useId();
  const messageId = useId();
  const finalFocusRef = useRef(finalFocus);
  useEffect(() => {
    finalFocusRef.current = finalFocus;
  });

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    cancelRef.current!.focus();
    return () => {
      dialog.close();
      const target = finalFocusRef.current?.();
      if (target) return target.focus();
      // Nút xác nhận bị khóa lúc đang xử lý làm mất focus; đóng xong đưa focus về chỗ đã mở.
      const lost = document.activeElement === document.body || dialog.contains(document.activeElement);
      if (lost && opener?.isConnected) opener.focus();
    };
  }, []);

  // Nút phụ biến mất ngay khi bấm (hộp vẫn mở) thì kéo theo focus.
  useEffect(() => {
    if (!altLabel && document.activeElement === document.body) cancelRef.current!.focus();
  }, [altLabel]);

  useEffect(() => {
    // Mở lại khi đang chạy animation đóng: bỏ class để hộp thoại hiện lại bình thường.
    if (open) ref.current!.classList.remove('closing');
    else animateOut(ref.current!, onExited);
  }, [open, onExited]);

  return (
    <dialog
      ref={ref}
      className="confirm"
      aria-labelledby={titleId}
      aria-describedby={highlight ? `${keyId} ${messageId}` : messageId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy && open) onCancel();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {highlight && (
        <p id={keyId} className="key">
          {highlight}
        </p>
      )}
      {children}
      <p id={messageId}>{message}</p>
      <div className="actions">
        <button ref={cancelRef} type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy || !open}>
          {cancelLabel}
        </button>
        {altLabel && (
          <button type="button" className="btn btn-secondary" onClick={onAlt} disabled={busy || !open}>
            {altLabel}
          </button>
        )}
        <button
          type="button"
          className={danger ? 'btn btn-danger' : 'btn btn-primary'}
          onClick={onConfirm}
          disabled={busy || !open}
          aria-busy={busy}
        >
          <BusyLabel busy={!!busy} label={confirmLabel} busyLabel={busyLabel} />
        </button>
      </div>
      <DialogClose onClick={onCancel} disabled={busy || !open} />
    </dialog>
  );
}
