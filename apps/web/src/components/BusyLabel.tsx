import type { ReactNode } from 'react';

/** Nhãn nút có trạng thái chờ: bận thì vòng xoay + "Đang …". Nút chứa nó tự đặt `disabled` và `aria-busy`. */
export function BusyLabel({ busy, label, busyLabel }: { busy: boolean; label: ReactNode; busyLabel: string }) {
  if (!busy) return <>{label}</>;
  return (
    <>
      <span className="spinner" aria-hidden="true" />
      {busyLabel}
    </>
  );
}
