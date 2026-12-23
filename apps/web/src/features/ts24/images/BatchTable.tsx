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
      return 'Chờ';
  }
}

/** Bảng ảnh: desktop là bảng; ≤640px mỗi ảnh một thẻ 2 hàng (tên/MST, trạng thái). */
export function BatchTable({ rows }: { rows: ImageRow[] }) {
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
              <td className="c-khach">{r.partner?.name ?? '–'}</td>
              <td className="c-st">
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
