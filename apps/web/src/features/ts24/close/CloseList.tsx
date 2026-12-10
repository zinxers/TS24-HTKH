import type { Ts24MineTicket } from '@ts24-htkh/shared';
import type { CloseState } from './close-batch';

const NO_DRAFT = 'Ticket tạo trước khi có tính năng này';

/** dd/MM HH:mm theo giờ Việt Nam. */
export function vnStamp(iso: string | null): string {
  if (!iso) return '';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`;
}

const statusText = (s?: CloseState) =>
  s?.state === 'busy' ? 'Đang đóng…' : s?.state === 'ok' ? '✓ Đã đóng' : s?.state === 'err' ? `✗ ${s.error ?? ''}` : '';

type Props = {
  items: Ts24MineTicket[];
  open: boolean;
  checked?: Set<number>;
  states?: Record<number, CloseState>;
  running?: boolean;
  onToggle?: (id: number) => void;
  onRestore: (t: Ts24MineTicket) => void;
};

/** Danh sách ticket: chưa đóng có checkbox, đã đóng chỉ xem; ≤768px mỗi ticket một thẻ (ts24.css). */
export function CloseList({ items, open, checked, states, running, onToggle, onRestore }: Props) {
  return (
    <ul className="ts24-tks" aria-label={open ? 'Ticket chưa đóng' : 'Ticket đã đóng trong 7 ngày'}>
      {items.map((t) => {
        const text = t.noiDung || t.title;
        const line = open ? `${t.name} · ${text} · tạo ${vnStamp(t.createdAt)}` : `${t.name} · ${text} · đóng ${vnStamp(t.closedAt)}`;
        const st = states?.[t.odooId];
        return (
          <li key={t.odooId} className="ts24-tk">
            {open ? (
              <label className="ts24-tk-main">
                <input
                  type="checkbox"
                  checked={checked?.has(t.odooId) ?? false}
                  disabled={running || st?.state === 'ok'}
                  onChange={() => onToggle?.(t.odooId)}
                />
                {line}
              </label>
            ) : (
              <span className="ts24-tk-main">{line}</span>
            )}
            {open && t.stage !== null && <span className="ts24-tk-stage">{t.stage === '' ? 'không thấy trên TS24' : t.stage}</span>}
            {open && <span className="ts24-tk-state">{statusText(st)}</span>}
            <button
              type="button"
              className="btn btn-secondary"
              disabled={t.draft === null || running}
              title={t.draft === null ? NO_DRAFT : undefined}
              onClick={() => onRestore(t)}
            >
              Thêm lại dòng nháp
            </button>
          </li>
        );
      })}
    </ul>
  );
}
