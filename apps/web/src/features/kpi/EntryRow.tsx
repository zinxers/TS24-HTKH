'use client';

import { KENH, PHAN_LOAI } from '@ts24-htkh/shared';
import type { useKpiDraft, DraftRow } from './useKpiDraft';

export function EntryRow({ row, index, draft }: { row: DraftRow; index: number; draft: ReturnType<typeof useKpiDraft> }) {
  const set = (patch: Parameters<typeof draft.updateRow>[1]) => draft.updateRow(row.rowId, patch);
  const err = (field: string) => row.errors[field];
  const props = (field: string, label: string) => ({
    className: err(field) ? 'kin invalid' : 'kin',
    'aria-label': `${label} dòng ${index}`,
    'aria-invalid': err(field) ? (true as const) : undefined,
  });
  const msg = (field: string) =>
    err(field) && (
      <span className="cell-err" role="alert">
        {err(field)}
      </span>
    );
  return (
    <tr className={Object.keys(row.errors).length > 0 ? 'has-error' : undefined}>
      <td data-label="Ticket">
        <div>
          <input {...props('ticket', 'Ticket')} value={row.ticket} onChange={(e) => set({ ticket: e.target.value })} />
          {msg('ticket')}
        </div>
      </td>
      <td data-label="Kênh">
        <div>
          <select {...props('kenh', 'Kênh - Tình trạng')} value={row.kenh} onChange={(e) => set({ kenh: e.target.value })}>
            <option value="">Chọn kênh - tình trạng</option>
            {KENH.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {msg('kenh')}
        </div>
      </td>
      <td data-label="Phân loại">
        <div>
          <select {...props('phanLoai', 'Phân loại')} value={row.phanLoai} onChange={(e) => set({ phanLoai: e.target.value })}>
            <option value="">Chọn phân loại</option>
            {PHAN_LOAI.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          {msg('phanLoai')}
        </div>
      </td>
      <td data-label="Nội dung">
        <div>
          <textarea {...props('noiDung', 'Nội dung')} rows={1} value={row.noiDung} onChange={(e) => set({ noiDung: e.target.value })} />
          {msg('noiDung')}
        </div>
      </td>
      <td className="x">
        <button className="icon-btn" type="button" aria-label={`Xóa dòng ${index}`} onClick={() => draft.removeRow(row.rowId)}>
          ✕
        </button>
      </td>
    </tr>
  );
}
