'use client';

import { useState, type ReactNode } from 'react';
import type { ConfirmDialogProps } from './ConfirmDialog';
import { ApiError } from '../lib/api-client';
import { errorMessage } from '../lib/errors';

export interface PendingAction {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  highlight?: string;
  /** Nút phụ giữa Hủy và nút chính; lỗi xử lý như `run`. */
  alt?: { label: string; run: () => Promise<void> };
  danger?: boolean;
  /** Nội dung thêm trong hộp thoại (ví dụ lựa chọn). */
  body?: ReactNode;
  /** Gọi API và cập nhật màn hình; chỉ chạy khi người dùng bấm xác nhận. */
  run: () => Promise<void>;
}

/** Mọi thao tác ghi: ask() mở ConfirmDialog, xác nhận mới chạy; 401 → onAuthLost, lỗi khác → error. */
export function useConfirmAction(onAuthLost: () => void) {
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm(run?: () => Promise<void>) {
    if (!run) return;
    setBusy(true);
    try {
      await run();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onAuthLost();
      else setError(errorMessage(e));
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  const dialogProps: ConfirmDialogProps = {
    open: pending !== null,
    title: pending?.title ?? '',
    message: pending?.message ?? '',
    confirmLabel: pending?.confirmLabel ?? '',
    cancelLabel: pending?.cancelLabel,
    highlight: pending?.highlight,
    danger: pending?.danger,
    children: pending?.body,
    busy,
    onConfirm: () => void confirm(pending?.run),
    altLabel: pending?.alt?.label,
    onAlt: () => void confirm(pending?.alt?.run),
    onCancel: () => setPending(null),
  };

  return {
    ask: (action: PendingAction) => {
      setError(null);
      setPending(action);
    },
    busy,
    error,
    setError,
    dialogProps,
  };
}
