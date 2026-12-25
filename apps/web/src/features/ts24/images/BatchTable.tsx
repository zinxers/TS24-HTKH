import type { Ts24Partner } from '@ts24-htkh/shared';
import { nameOnly, PartnerCell } from '../PartnerCell';
import type { ImageRow } from './useTicketBatch';

/** Trạng thái dòng, câu chữ theo spec 6.2. */
export function rowStatus(r: ImageRow): string {
  switch (r.state) {
    case 'ok':
      return `✓ ${r.result?.name ?? ''}${r.closed ? ' · đã đóng' : ''}`;
    case 'run':
      return '⟳ đang gửi';
    case 'unknown':
      return '? Không rõ đã tạo chưa – kiểm tra trên TS24';
    case 'err':
      return `✗ ${r.error ?? ''}`;
    default:
      return nameOnly(r) ? 'Chờ, kiểm tra khách' : 'Chờ';
  }
}

/** Bảng ảnh: desktop là bảng; ≤640px mỗi ảnh một thẻ 2 hàng (số, tên, MST; trạng thái), thêm hàng Khách khi MST ra nhiều khách hoặc chỉ khớp tên. */
export function BatchTable({ rows, locked, onPick }: { rows: ImageRow[]; locked: boolean; onPick: (rowId: string, partner: Ts24Partner) => void }) {
  return (
    <div className="ts24-batch-wrap">
      <table className="ts24-batch" aria-label="Ảnh trong lô">
        <colgroup>
          <col className="c-no" />
          <col className="c-name" />
          <col className="c-mst" />
          <col className="c-kenh" />
          <col className="c-khach" />
          <col className="c-st" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Ảnh</th>
            <th scope="col">MST</th>
            <th scope="col">Kênh</th>
            <th scope="col">Khách</th>
            <th scope="col">Trạng thái</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className={`st-${r.state}`}>
              <td className="c-no num">{i + 1}</td>
              <td className="c-name" title={r.file.name}>{r.file.name}</td>
              <td className="c-mst">{r.mst || '–'}</td>
              <td className="c-kenh">{r.mst ? r.kenhCode : '–'}</td>
              <td className="c-khach">
                <PartnerCell
                  label={`Khách của ${r.file.name}`}
                  mst={r.mst}
                  partner={r.partner}
                  candidates={r.candidates}
                  disabled={locked || r.state !== 'wait'}
                  onPick={(p) => onPick(r.id, p)}
                />
              </td>
              <td className={r.state === 'wait' && nameOnly(r) ? 'c-st tone-warn' : 'c-st'}>
                {rowStatus(r)}
                {r.result?.warning && <span className="warn">{r.result.warning}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
