'use client';

import { useOpenCount } from './useOpenCount';

/** Số ticket của mình đang mở, gắn trên tab Đóng ticket của dock; không hiện khi chưa đăng nhập TS24. */
export function Ts24OpenBadge() {
  const count = useOpenCount();
  return count === null ? null : <span className="badge">{count}</span>;
}
