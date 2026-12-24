'use client';

import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { lineList } from '../../../lib/line-list';
import { runningNotice } from '../BatchNotice';

export type ExcelAsk = 'create' | 'stop' | 'clear' | null;

type Props = {
  ask: ExcelAsk;
  close: () => void;
  valid: number;
  bad: number;
  rowCount: number;
  date: string;
  future: boolean;
  count: 1 | 2;
  dups: number[];
  partnerHint: string | null;
  progress: { done: number; total: number };
  leaveOpen: boolean;
  onStay: () => void;
  onLeave: () => void;
  onCreate: () => void;
  onDropDups: () => void;
  onStop: () => void;
  onClear: () => void;
};

/** Các hộp xác nhận của màn Ticket từ Excel (GĐ 2: mẫu 2026-12-22). */
export function ExcelDialogs(p: Props) {
  const message = [
    `Ngày áp dụng ${p.date.split('-').reverse().join('/')}${p.future ? ' (ở tương lai, kiểm tra lại)' : ''}. Ticket đóng ngay sau khi tạo; mỗi ticket thêm ${p.count} dòng nháp vào Báo cáo.`,
    ...(p.bad > 0 ? [`Bỏ qua ${p.bad} dòng lỗi.`] : []),
    ...(p.dups.length > 0 ? [`Dòng ${lineList(p.dups)} trùng MST, Kênh và Nội dung với dòng trước.`] : []),
    ...(p.partnerHint ? [p.partnerHint] : []),
  ].join('\n');
  return (
    <>
      <ConfirmDialog
        open={p.ask === 'create'}
        title={`Tạo ${p.valid} ticket trên TS24?`}
        highlight={`${p.valid} khách sẽ nhận email từ TS24. Không thu hồi được.`}
        message={message}
        confirmLabel={`Tạo ${p.valid} ticket`}
        finalFocus={runningNotice}
        altLabel={p.dups.length > 0 ? `Bỏ ${p.dups.length} dòng trùng` : undefined}
        onAlt={() => {
          if (p.dups.length === p.valid) p.close(); // không còn dòng nào để tạo
          p.onDropDups();
        }}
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
        cancelLabel="Chạy tiếp"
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
        message={`Đang tạo ${p.progress.done}/${p.progress.total} ticket. Rời trang sẽ dừng các dòng chưa gửi; ticket đang gửi dở có thể đã được tạo.`}
        cancelLabel="Ở lại"
        confirmLabel="Rời trang"
        danger
        onCancel={p.onStay}
        onConfirm={p.onLeave}
      />
    </>
  );
}
