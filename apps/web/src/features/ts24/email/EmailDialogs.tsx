'use client';

import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { lineList } from '../../../lib/line-list';
import { runningNotice } from '../BatchNotice';

export type EmailAsk = 'create' | 'stop' | 'clear' | null;

type Props = {
  ask: EmailAsk;
  close: () => void;
  valid: number;
  fresh: number;
  rowCount: number;
  dups: { line: number; dup: number }[];
  maybeSent: number[];
  progress: { done: number; total: number };
  leaveOpen: boolean;
  onStay: () => void;
  onLeave: () => void;
  onCreate: () => void;
  onStop: () => void;
  onClear: () => void;
};

/** Các hộp xác nhận của màn Email thông báo (chữ nguyên văn hệ thống cũ). */
export function EmailDialogs(p: Props) {
  const label = `Tạo và gửi ${p.valid} email`;
  const message =
    `${p.valid} khách sẽ nhận mail (mỗi khách 2 mail: mail khởi tạo ticket và mail thông báo). Mail đã gửi không thu hồi được. Ticket sẽ được đóng sau khi gửi.\n` +
    'Tiêu đề mail khách nhận do TS24 đặt: Re: TICKET/…; Tiêu đề trong file là tiêu đề ticket và dòng đầu in đậm của mail.\n' +
    'Mỗi ticket thêm 1 dòng nháp vào Báo cáo.' +
    (p.fresh > 0 ? `\nSẽ tạo ${p.fresh} liên hệ mới trên TS24 (tên là email, thuộc công ty có MST đó).` : '') +
    (p.maybeSent.length
      ? `\n\nCó thể đã gửi trong 7 ngày qua (cùng MST và Tiêu đề, vẫn gửi nếu bấm tiếp): dòng ${lineList(p.maybeSent)}.`
      : '') +
    (p.dups.length
      ? `\n\nTrùng MST, Email và Tiêu đề trong file (vẫn gửi):\n${p.dups.map((d) => `Dòng ${d.line} (trùng dòng ${d.dup})`).join(', ')}`
      : '');
  const done = (fn: () => void) => () => {
    p.close();
    fn();
  };
  return (
    <>
      <ConfirmDialog open={p.ask === 'create'} title="Gửi email thông báo" message={message} confirmLabel={label} onCancel={p.close} onConfirm={done(p.onCreate)} finalFocus={runningNotice} />
      <ConfirmDialog
        open={p.ask === 'stop'}
        title="Dừng gửi email?"
        message="Không gửi dòng mới; dòng đang gửi chạy nốt."
        cancelLabel="Chạy tiếp"
        confirmLabel="Dừng"
        danger
        onCancel={p.close}
        onConfirm={done(p.onStop)}
      />
      <ConfirmDialog
        open={p.ask === 'clear'}
        title="Xóa danh sách?"
        message={`Xóa ${p.rowCount} dòng khỏi danh sách? Ticket và mail đã gửi không bị ảnh hưởng.`}
        confirmLabel="Xóa"
        danger
        onCancel={p.close}
        onConfirm={done(p.onClear)}
      />
      <ConfirmDialog
        open={p.leaveOpen}
        title="Rời trang?"
        message={`Đang gửi ${p.progress.done}/${p.progress.total} email. Rời trang sẽ dừng các dòng chưa gửi; dòng đang gửi dở có thể đã được gửi.`}
        cancelLabel="Ở lại"
        confirmLabel="Rời trang"
        danger
        onCancel={p.onStay}
        onConfirm={p.onLeave}
      />
    </>
  );
}
