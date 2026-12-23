'use client';

import type { ScheduleStatus } from '@ts24-htkh/shared';
import { BusyLabel } from '../../components/BusyLabel';
import { RowMenu, type RowMenuItem } from '../accounts/RowMenu';

const STATUS: Record<ScheduleStatus, string> = {
  none: 'Chưa có lịch',
  draft: 'Chưa công bố',
  published: 'Đã công bố',
  changed: 'Có thay đổi chưa công bố',
};

/** Nhãn trạng thái: nhận focus sau khi lưu, công bố vì nút vừa bấm đã tắt. */
export const SCH_STATUS_ID = 'sch-status';
/** Tên tháng: nhận focus sau khi bấm nút tới tháng khác vì nút đó mất theo. */
export const SCH_MONTH_ID = 'sch-month';

interface Props {
  label: string;
  onShift: (n: number) => void;
  /** Người không phải Trưởng phòng chỉ nhận `published` hoặc `draft` ("Chưa công bố"). */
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
    onSave: () => void;
    /** Có gì mới để công bố. */
    canPublish: boolean;
    onPublish: () => void;
  };
  busy: boolean;
  /** Chỉ Trưởng phòng: việc của đầu trang, màn hẹp gom cùng việc ít dùng vào menu Thêm. */
  more?: RowMenuItem[];
  downloading?: boolean;
}

/** Hàng điều khiển trang /schedule (mẫu duyệt 2026-12-02). */
export function ScheduleToolbar(p: Props) {
  const more = [
    ...(p.more ?? []),
    ...(p.edit ? [{ label: 'Cập nhật nhân sự', onSelect: p.edit.onSync }] : []),
    ...(p.edit?.canRecalculate ? [{ label: 'Tính lại', onSelect: p.edit.onRecalculate }] : []),
  ];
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
        <span id={SCH_MONTH_ID} tabIndex={-1} className="sch-mon-label">{p.label}</span>
        <button
          type="button"
          className="icon-btn"
          aria-label="Tháng sau"
          onClick={() => p.onShift(1)}
        >
          ›
        </button>
      </div>
      {p.status && <span id={SCH_STATUS_ID} role="status" tabIndex={-1} className={`sch-status ${p.status}`}>{STATUS[p.status]}</span>}
      {p.showDraft === false && p.editedCount > 0 && <span className="sch-chip changed">{p.editedCount} ô sửa chưa lưu</span>}
      {p.onShowDraft && <span className="sch-view muted" aria-hidden="true">Đang xem:</span>}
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
      {(p.edit || more.length > 0) && (
        <div className="sch-actions">
          {more.length > 0 && (
            <span className="sch-narrow">
              <RowMenu label="Thêm việc với lịch" items={more} disabled={p.busy} trigger={<BusyLabel busy={!!p.downloading} label={<>Thêm <span aria-hidden="true">▾</span></>} busyLabel="Đang tạo file…" />} />
            </span>
          )}
          {p.edit && (<>
          <button
            type="button"
            className="btn btn-secondary sch-wide"
            disabled={p.busy}
            onClick={p.edit.onSync}
          >
            Cập nhật nhân sự
          </button>
          {p.edit.canRecalculate && (
            <button
              type="button"
              className="btn btn-secondary sch-wide"
              disabled={p.busy}
              onClick={p.edit.onRecalculate}
            >
              Tính lại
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
          </>)}
        </div>
      )}
    </div>
  );
}
