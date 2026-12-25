import { useId } from 'react';
import { TS24_PARTNER_MAX, ts24MstQuery, type Ts24Partner } from '@ts24-htkh/shared';
import { lineList } from '../../lib/line-list';

type Props = {
  label: string;
  mst: string;
  partner: { id: number; name: string } | null;
  /** Các khách khớp MST; rỗng khi không có khách hoặc chỉ có một khách đúng MST. */
  candidates: Ts24Partner[];
  disabled: boolean;
  onPick: (partner: Ts24Partner) => void;
};

/** Không khách nào đúng MST, TS24 chỉ tìm được theo tên: có thể nhầm khách. */
export const nameOnly = ({ mst, candidates }: { mst: string; candidates: Ts24Partner[] }) =>
  candidates.length > 0 && !candidates.some((c) => c.vat === ts24MstQuery(mst));

const join = (...parts: string[]) => parts.filter(Boolean).join(' · ');

/** Ô Khách của bảng Ticket từ ảnh và từ Excel: tên khách (kèm cảnh báo khi chỉ khớp tên), hoặc ô chọn khi MST ra nhiều khách. */
export function PartnerCell({ label, mst, partner, candidates, disabled, onPick }: Props) {
  const noteId = useId();
  if (candidates.length === 0) return partner?.name ?? '–';
  const picked = candidates.find((c) => c.id === partner?.id);
  const detail = picked && join(picked.vat, picked.email); // ô chọn hẹp cắt mất MST, email nên nhắc lại ở dưới
  if (candidates.length === 1)
    return (
      <div className="ts24-partner">
        <span>{partner?.name}</span>{' '}
        {detail && <small>{detail}</small>}{' '}
        {nameOnly({ mst, candidates }) && <small>1 khách có tên chứa MST, không đúng MST</small>}
      </div>
    );
  const more = candidates.length >= TS24_PARTNER_MAX ? ', có thể còn nữa' : '';
  return (
    <div className="ts24-partner">
      <select
        aria-label={label}
        aria-describedby={noteId}
        value={partner?.id}
        disabled={disabled}
        onChange={(e) => onPick(candidates.find((c) => c.id === Number(e.target.value))!)}
      >
        {candidates.map((c) => (
          <option key={c.id} value={c.id}>{join(c.name, c.vat, c.email)}</option>
        ))}
      </select>
      <div id={noteId}>
        {detail && <small>{detail}</small>}{' '}
        <small>{candidates.length} khách {nameOnly({ mst, candidates }) ? 'có tên chứa MST' : 'trùng MST'}{more}</small>
      </div>
    </div>
  );
}

/** Câu nhắc ở hộp xác nhận tạo; `null` khi mọi dòng chờ đều có đúng một khách đúng MST. */
export function partnerHint(rows: { line: number; state: string; mst: string; candidates: Ts24Partner[] }[]): string | null {
  const wait = rows.filter((r) => r.state === 'wait');
  const named = wait.filter(nameOnly).map((r) => r.line);
  const many = wait.filter((r) => r.candidates.length > 1 && !nameOnly(r)).map((r) => r.line);
  const parts = [named.length > 0 && `Dòng ${lineList(named)} chỉ khớp theo tên, không đúng MST.`, many.length > 0 && `Dòng ${lineList(many)} có nhiều khách trùng MST.`].filter(Boolean);
  return parts.length > 0 ? `${parts.join(' ')} Kiểm tra cột Khách trước khi tạo.` : null;
}
