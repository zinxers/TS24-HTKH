'use client';

import { useState } from 'react';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { clearLastBatch, loadLastBatch, type LastBatch } from './last-batch';

const vnAt = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(iso))
    .replace(',', '');

/** Nhắc các dòng chưa rõ, lỗi và chưa gửi của lô Excel gần nhất trên máy này. Dòng chưa gửi nạp lại được vào danh sách; các dòng khác chỉ xem. */
export function LastBatchCard({ userId, onReload }: { userId: string; onReload?: (waiting: LastBatch['rows']) => void }) {
  const [batch, setBatch] = useState(() => loadLastBatch(userId));
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState(false);
  const count = (state: string) => batch?.rows.filter((r) => r.state === state).length ?? 0;
  const [unknown, err, wait] = [count('unknown'), count('err'), count('wait')];
  const waiting = batch?.rows.filter((r) => r.state === 'wait') ?? [];
  const reload = onReload && wait > 0 && waiting.every((r) => r.send); // dòng nhớ từ bản cũ thiếu dữ liệu để nạp
  const parts = [unknown > 0 && `${unknown} dòng chưa rõ`, err > 0 && `${err} dòng lỗi`, wait > 0 && `${wait} dòng chưa gửi`].filter(Boolean).join(', ');

  return (
    <>
      {batch && (
        <section className="ts24-result" aria-label="Lô trước">
          <p>
            <b>{`Lô trước (${vnAt(batch.at)}) còn ${parts}.`}</b>
            {unknown > 0 && <span> Kiểm tra dòng chưa rõ trên TS24 trước khi tạo lại.</span>}
            {reload && <span> Dòng đã tạo không bị nạp lại.</span>}
            {wait > 0 && !reload && <span> Đừng nạp lại cả file vì dòng đã tạo sẽ bị trùng; chỉ nạp các dòng ghi &quot;Chưa gửi&quot;.</span>}
          </p>
          <div className="ts24-actions">
            {reload && (
              <button type="button" className="btn btn-primary" onClick={() => onReload(waiting)}>
                Nạp lại {wait} dòng chưa gửi
              </button>
            )}
            <button type="button" className="btn btn-secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? 'Ẩn' : 'Xem'} {batch.rows.length} dòng
            </button>
            <button type="button" className="text-btn" onClick={() => setAsk(true)}>
              Đã xử lý, bỏ danh sách
            </button>
          </div>
          {open && (
            <div className="ts24-batch-wrap">
              <table className="ts24-batch ts24-xl" aria-label="Dòng cần xem của lô trước">
                <colgroup>
                  <col className="c-no" />
                  <col className="c-mst" />
                  <col className="c-khach" />
                  <col className="c-nd" />
                  <col className="c-st" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Dòng</th>
                    <th scope="col">MST</th>
                    <th scope="col">Khách</th>
                    <th scope="col">Nội dung</th>
                    <th scope="col">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {batch.rows.map((r, i) => (
                    <tr key={i} className={`st-${r.state}`}>
                      <td className="c-no num">{r.line}</td>
                      <td className="c-mst">{r.mst || '–'}</td>
                      <td className="c-khach">{r.khach || '–'}</td>
                      <td className="c-nd" title={r.noiDung}>{r.noiDung}</td>
                      <td className={`c-st tone-${r.state}`}>{`${{ err: '✗ ', unknown: '? ', wait: '' }[r.state]}${r.text}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      <ConfirmDialog
        open={ask}
        title="Bỏ danh sách lô trước?"
        message={`Bỏ ${parts} khỏi máy này. Ticket trên TS24 không bị ảnh hưởng.`}
        confirmLabel="Bỏ danh sách"
        danger
        finalFocus={() => (loadLastBatch(userId) ? null : document.querySelector<HTMLElement>('.ts24-drop input'))}
        onCancel={() => setAsk(false)}
        onConfirm={() => {
          clearLastBatch(userId);
          setBatch(null);
          setAsk(false);
        }}
      />
    </>
  );
}
