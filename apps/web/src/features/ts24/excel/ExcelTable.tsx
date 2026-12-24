import type { Ts24Partner } from '@ts24-htkh/shared';
import { PartnerCell } from '../PartnerCell';
import { excelStatus, type ExcelRow } from './excel-status';

/** Bảng dòng Excel: desktop là bảng; ≤640px mỗi dòng một thẻ (MST, trạng thái, nội dung). */
export function ExcelTable({ rows, locked, onPick }: { rows: ExcelRow[]; locked: boolean; onPick: (rowId: string, partner: Ts24Partner) => void }) {
  return (
    <div className="ts24-batch-wrap">
      <table className="ts24-batch ts24-xl" aria-label="Dòng ticket từ Excel">
        <colgroup>
          <col className="c-no" />
          <col className="c-mst" />
          <col className="c-kenh" />
          <col className="c-khach" />
          <col className="c-nd" />
          <col className="c-st" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Dòng</th>
            <th scope="col">MST</th>
            <th scope="col">Kênh</th>
            <th scope="col">Khách</th>
            <th scope="col">Nội dung</th>
            <th scope="col">Trạng thái</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const st = excelStatus(r);
            return (
              <tr key={r.id} className={`st-${r.state}`}>
                <td className="c-no num">{r.line}</td>
                <td className="c-mst">{r.mst || '–'}</td>
                <td className="c-kenh">{r.kenhCode || '–'}</td>
                <td className="c-khach">
                  <PartnerCell
                    label={`Khách dòng ${r.line}`}
                    mst={r.mst}
                    partner={r.partner}
                    candidates={r.candidates}
                    disabled={locked || r.state !== 'wait'}
                    onPick={(p) => onPick(r.id, p)}
                  />
                </td>
                <td className="c-nd" title={r.noiDung}>{r.noiDung}</td>
                <td className={`c-st tone-${st.tone}`}>
                  {st.text}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
