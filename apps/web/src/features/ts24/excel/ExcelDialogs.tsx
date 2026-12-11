'use client';

import { ConfirmDialog } from '../../../components/ConfirmDialog';

export type ExcelAsk = 'create' | 'stop' | 'clear' | null;

type Props = {
  ask: ExcelAsk;
  close: () => void;
  valid: number;
  rowCount: number;
  date: string;
  future: boolean;
  count: 1 | 2;
  dups: number[];
  progress: { done: number; total: number };
  leaveOpen: boolean;
  onStay: () => void;
  onLeave: () => void;
  onCreate: () => void;
  onStop: () => void;
  onClear: () => void;
};

/** Các hộp xác nhận của màn Ticket từ Excel (chữ nguyên văn hệ thống cũ). */
export function ExcelDialogs(p: Props) {
  const message = [
    `Tạo ${p.valid} ticket trên TS24 (mỗi dòng 1 ticket)?`,
    `Ngày áp dụng: ${p.date.split('-').reverse().join('/')}${p.future ? ' — cảnh báo' : ''}.`,
    'Mỗi ticket TS24 sẽ gửi email báo đã nhận yêu cầu cho khách.',
    'Ticket sẽ được đóng ngay sau khi tạo.',
    `Mỗi ticket thêm ${p.count === 2 ? '2 dòng nháp (tiếp nhận + hoàn thành)' : '1 dòng nháp (chỉ hoàn thành)'} vào Báo cáo.`,
    ...(p.dups.length ? ['', 'Trùng MST, Kênh và Nội dung trong file (vẫn tạo):', `Dòng ${p.dups.join(', ')}`] : []),
  ].join('\n');
  return (
    <>
      <ConfirmDialog
        open={p.ask === 'create'}
        title="Tạo ticket từ Excel"
        message={message}
        confirmLabel={`Tạo ${p.valid} ticket`}
        onCancel={p.close}
        onConfirm={() => {
          p.close();
          p.onCreate();
        }}
      />
      <ConfirmDialog
        open={p.ask === 'stop'}
        title="Dừng tạo ticket?"
        message="Không gửi dòng mới; dòng đang gửi chạy nốt."
        confirmLabel="Dừng"
        danger
        onCancel={p.close}
        onConfirm={() => {
          p.close();
          p.onStop();
        }}
      />
      <ConfirmDialog
        open={p.ask === 'clear'}
        title="Xóa danh sách?"
        message={`Xóa ${p.rowCount} dòng khỏi danh sách? Ticket đã tạo không bị ảnh hưởng.`}
        confirmLabel="Xóa"
        danger
        onCancel={p.close}
        onConfirm={() => {
          p.close();
          p.onClear();
        }}
      />
      <ConfirmDialog
        open={p.leaveOpen}
        title="Rời trang?"
        message={`Đang tạo ${p.progress.done}/${p.progress.total} ticket. Rời trang sẽ dừng các dòng chưa gửi; ticket đang gửi dở có thể đã được tạo. Vẫn rời?`}
        confirmLabel="Rời trang"
        danger
        onCancel={p.onStay}
        onConfirm={p.onLeave}
      />
    </>
  );
}
