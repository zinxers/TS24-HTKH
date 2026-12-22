'use client';

import type { ScheduleStatus } from '@ts24-htkh/shared';

const STATUS: Record<ScheduleStatus, string> = {
  none: 'Chưa có lịch',
  draft: 'Chưa công bố',
  published: 'Đã công bố',
  changed: 'Có thay đổi chưa công bố',
};

/** Nhãn trạng thái: nhận focus sau khi lưu, công bố vì nút vừa bấm đã tắt. */
export const SCH_STATUS_ID = 'sch-status';

interface Props {
  label: string;
  onShift: (n: number) => void;
  /** Chỉ Trưởng phòng: nhãn trạng thái và chuyển bản công bố/nháp. */
  status?: ScheduleStatus;
  /** Số ô đã sửa, chưa lưu. */
  editedCount: number;
  showDraft?: boolean;
  onShowDraft?: (draft: boolean) => void;
  /** Nút ghi của Trưởng phòng ở bản nháp. */
  edit?: {
    onSync: () => void;
    onRecalculate: () => void;
    /** Ẩn khi tháng chỉ có 1 tuần và tháng trước chưa có lịch. */
    canRecalculate: boolean;
    onDiscard: () => void;
    onSave: () => void;
    /** Có gì mới để công bố. */
    canPublish: boolean;
    onPublish: () => void;
  };
  busy: boolean;
}

/** Hàng điều khiển trang /schedule (mẫu duyệt 2026-12-02). */
export function ScheduleToolbar(p: Props) {
  return (
    <div className="sch-bar">
      <div className="sch-mon">
        <button
          type="button"
          className="icon-btn"
          aria-label="Tháng trước"
          onClick={() => p.onShift(-1)}
        >
          ‹
        </button>
        <span className="sch-mon-label">{p.label}</span>
        <button
          type="button"
          className="icon-btn"
          aria-label="Tháng sau"
          onClick={() => p.onShift(1)}
        >
          ›
        </button>
      </div>
      {p.status && <span id={SCH_STATUS_ID} tabIndex={-1} className={`sch-chip ${p.status}`}>{STATUS[p.status]}</span>}
      {p.editedCount > 0 && <span className="sch-chip changed">{p.editedCount} ô sửa chưa lưu</span>}
      {p.onShowDraft && (
        <div className="chips" role="group" aria-label="Phiên bản">
          <button
            type="button"
            className="chip"
            aria-pressed={!p.showDraft}
            onClick={() => p.onShowDraft!(false)}
          >
            Bản công bố
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={!!p.showDraft}
            onClick={() => p.onShowDraft!(true)}
          >
            Bản nháp
          </button>
        </div>
      )}
      <span className="sch-sp" />
      {p.edit && (
        <div className="sch-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={p.busy}
            onClick={p.edit.onSync}
          >
            Cập nhật nhân sự
          </button>
          {p.edit.canRecalculate && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={p.busy}
              onClick={p.edit.onRecalculate}
            >
              Tính lại
            </button>
          )}
          {p.editedCount > 0 && (
            <button type="button" className="text-btn" disabled={p.busy} onClick={p.edit.onDiscard}>
              Bỏ thay đổi
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            disabled={p.busy || p.editedCount === 0}
            onClick={p.edit.onSave}
          >
            Lưu nháp
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={p.busy || !p.edit.canPublish}
            onClick={p.edit.onPublish}
          >
            Công bố
          </button>
        </div>
      )}
    </div>
  );
}
