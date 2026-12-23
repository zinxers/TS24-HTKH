'use client';

import { KENH, PHAN_LOAI } from '@ts24-htkh/shared';
import { memo } from 'react';
import type { DraftRow, Editable } from './useKpiDraft';

export const ENTRY_FIELDS = ['ticket', 'kenh', 'phanLoai', 'noiDung'] as const;
export type EntryField = (typeof ENTRY_FIELDS)[number];

/** `id` của ô, để đưa focus tới. */
export const rowFieldId = (rowId: string, field: EntryField) => `kpi-${rowId}-${field}`;

/** Đưa con trỏ tới ô sai đầu tiên của dòng. */
export const focusError = (rowId: string, errors: Record<string, string>) =>
  document.getElementById(rowFieldId(rowId, ENTRY_FIELDS.find((f) => errors[f]) ?? 'ticket'))?.focus();

/** Thao tác trên dòng; hàm phải giữ nguyên qua các lần vẽ để `memo` có tác dụng. */
export interface RowActions {
  /** Enter ở ô Nội dung. */
  onEnter: (rowId: string) => void;
  onDuplicate: (rowId: string) => void;
  onRemove: (rowId: string) => void;
}

interface Props {
  row: DraftRow;
  index: number;
  /** Đủ số dòng tối đa: khóa nhân bản. */
  full: boolean;
  onChange: (rowId: string, patch: Editable) => void;
  actions: RowActions;
}

/** `memo`: nháp tới 1000 dòng, gõ một ô chỉ vẽ lại dòng đó. */
export const EntryRow = memo(function EntryRow({ row, index, full, onChange, actions }: Props) {
  const set = (patch: Editable) => onChange(row.rowId, patch);
  const err = (field: string) => row.errors[field];
  const props = (field: EntryField, label: string) => ({
    id: rowFieldId(row.rowId, field),
    className: err(field) ? 'kin invalid' : 'kin',
    'aria-label': `${label} dòng ${index}`,
    'aria-invalid': err(field) ? (true as const) : undefined,
    'aria-describedby': err(field) ? `${rowFieldId(row.rowId, field)}-err` : undefined,
  });
  // Không role="alert": nhập Excel có thể ra hàng trăm ô lỗi; câu tổng trên bảng đã đọc lên.
  const msg = (field: EntryField) =>
    err(field) && (
      <span id={`${rowFieldId(row.rowId, field)}-err`} className="cell-err">
        {err(field)}
      </span>
    );
  return (
    <tr className={Object.keys(row.errors).length > 0 ? 'has-error' : undefined}>
      <td className="no" data-label="Dòng">
        {index}
      </td>
      <td data-label="Ticket">
        <div>
          <input {...props('ticket', 'Ticket')} placeholder="TICKET/123456" value={row.ticket} onChange={(e) => set({ ticket: e.target.value })} />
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
          <textarea
            {...props('noiDung', 'Nội dung')}
            rows={1}
            value={row.noiDung}
            onChange={(e) => set({ noiDung: e.target.value })}
            onKeyDown={(e) => {
              // isComposing: Enter đang chốt chữ của bộ gõ tiếng Việt.
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              actions.onEnter(row.rowId);
            }}
          />
          {msg('noiDung')}
        </div>
      </td>
      <td className="x">
        <button className="icon-btn" type="button" aria-label={`Nhân bản dòng ${index}`} title="Nhân bản dòng" disabled={full} onClick={() => actions.onDuplicate(row.rowId)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="12" height="12" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        </button>
        <button className="icon-btn" type="button" aria-label={`Xóa dòng ${index}`} title="Xóa dòng" onClick={() => actions.onRemove(row.rowId)}>
          ✕
        </button>
      </td>
    </tr>
  );
});
