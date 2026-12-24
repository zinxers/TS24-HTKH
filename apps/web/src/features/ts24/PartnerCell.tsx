import { useId } from 'react';
import { TS24_PARTNER_MAX, ts24MstQuery, type Ts24Partner } from '@ts24-htkh/shared';

type Props = {
  label: string;
  mst: string;
  partner: { id: number; name: string } | null;
  /** Các khách khớp MST; rỗng khi chỉ có một khách hoặc không có khách. */
  candidates: Ts24Partner[];
  disabled: boolean;
  onPick: (partner: Ts24Partner) => void;
};

/** Không khách nào đúng MST thì TS24 tìm theo tên. */
const byMst = (mst: string, candidates: Ts24Partner[]) => candidates.some((c) => c.vat === ts24MstQuery(mst));

const join = (...parts: string[]) => parts.filter(Boolean).join(' · ');

/** Ô Khách của bảng Ticket từ ảnh và từ Excel: tên khách, hoặc ô chọn khi MST ra nhiều khách. */
export function PartnerCell({ label, mst, partner, candidates, disabled, onPick }: Props) {
  const noteId = useId();
  if (candidates.length === 0) return partner?.name ?? '–';
  const picked = candidates.find((c) => c.id === partner?.id);
  const detail = picked && join(picked.vat, picked.email); // ô chọn hẹp cắt mất MST, email nên nhắc lại ở dưới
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
        <small>{candidates.length} khách {byMst(mst, candidates) ? 'trùng MST' : 'có tên chứa MST'}{more}</small>
      </div>
    </div>
  );
}

/** Câu nhắc ở hộp xác nhận tạo; `null` khi không có dòng chờ nào nhiều khách. */
export function partnerHint(rows: { state: string; mst: string; candidates: Ts24Partner[] }[]): string | null {
  const many = rows.filter((r) => r.state === 'wait' && r.candidates.length > 0);
  const exact = many.filter((r) => byMst(r.mst, r.candidates)).length;
  const named = many.length - exact;
  const parts = [exact > 0 && `${exact} dòng có nhiều khách trùng MST`, named > 0 && `${named} dòng có nhiều khách tìm theo tên`].filter(Boolean);
  return parts.length > 0 ? `${parts.join(', ')}. Kiểm tra cột Khách trước khi tạo.` : null;
}
