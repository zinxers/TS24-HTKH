import type { EvaluationTeam, EvaluationView } from '@ts24-htkh/shared';
import { BusyLabel } from '../../components/BusyLabel';
import { dateTime, dayMonth, EV_STATUS, shownTeams } from './labels';
import { EV_LOAD_ID } from './usePreviousMonth';

/** Nhãn trạng thái nhận focus sau khi lưu, gửi, duyệt vì nút vừa bấm đã tắt. */
export const EV_STATUS_ID = 'ev-status';

interface Props {
  label: string;
  onShift: (n: number) => void;
  canNext: boolean;
  /** null khi đang tải hoặc tải lỗi: chỉ còn nút đổi tháng. */
  view: EvaluationView | null;
  busy: boolean;
  downloading: boolean;
  dirty: boolean;
  /** Vừa lưu xong, chưa sửa thêm. */
  saved: boolean;
  invalid: boolean;
  canLoadPrevious: boolean;
  loadingPrevious: boolean;
  onLoadPrevious: () => void;
  onSave: () => void;
  onSubmit: (team: EvaluationTeam, label: string) => void;
  onApprove: () => void;
  onDownload: () => void;
  onAddPerson: () => void;
}

/** Hàng tháng, trạng thái và nút việc. Vùng chọn tháng dùng chung kiểu với Lịch làm việc. */
export function EvaluationToolbar(p: Props) {
  const { view } = p;
  const isHead = !!view?.head;
  const mine = isHead ? undefined : view?.teams[0];
  const hint = p.invalid ? 'Có ô điểm chưa đúng' : p.dirty ? `Lưu trước khi ${isHead ? 'duyệt' : 'gửi'}` : null;
  const status = mine
    ? view!.status === 'approved'
      ? { text: EV_STATUS.approved, kind: 'published' }
      : mine.submitted
        ? { text: 'Đã gửi Trưởng phòng', kind: 'published' }
        : { text: 'Đang chấm, chưa gửi', kind: '' }
    : view && { text: EV_STATUS[view.status], kind: { scoring: '', ready: 'changed', approved: 'published', changed: 'changed' }[view.status] };

  return (
    <div className="sch-bar">
      <div className="sch-mon">
        <button type="button" className="icon-btn" aria-label="Tháng trước" disabled={p.busy} onClick={() => p.onShift(-1)}>
          ‹
        </button>
        <span className="sch-mon-label">{p.label}</span>
        <button type="button" className="icon-btn" aria-label="Tháng sau" disabled={p.busy || !p.canNext} onClick={() => p.onShift(1)}>
          ›
        </button>
      </div>
      {status && (
        <span id={EV_STATUS_ID} role="status" tabIndex={-1} className={`sch-status ${status.kind}`}>
          {status.text}
          {p.saved && ' · Đã lưu'}
        </span>
      )}
      <span className="sch-sp" />
      {view && (isHead || mine?.editable) && (
        <div className="ev-acts">
          {hint && <span className="ev-hint">{hint}</span>}
          {isHead && view.candidates.length > 0 && (
            <button type="button" className="btn btn-secondary" disabled={p.busy} onClick={p.onAddPerson}>
              Thêm người
            </button>
          )}
          {isHead && view.approvedAt && (
            <button type="button" className="btn btn-secondary" disabled={p.busy} aria-busy={p.downloading} onClick={p.onDownload}>
              <BusyLabel busy={p.downloading} label="Tải Excel bản đã duyệt" busyLabel="Đang tạo file…" />
            </button>
          )}
          {p.canLoadPrevious && (
            <button
              id={EV_LOAD_ID}
              type="button"
              className="btn btn-secondary"
              disabled={p.busy}
              aria-busy={p.loadingPrevious}
              onClick={p.onLoadPrevious}
            >
              <BusyLabel busy={p.loadingPrevious} label="Tải ĐG tháng trước" busyLabel="Đang tải…" />
            </button>
          )}
          <button type="button" className="btn btn-secondary" disabled={p.busy || !p.dirty || p.invalid} onClick={p.onSave}>
            Lưu
          </button>
          {isHead ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={p.busy || p.dirty || view.status === 'scoring'}
              onClick={p.onApprove}
            >
              {view.approvedAt ? 'Duyệt lại' : 'Duyệt'}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={p.busy || p.dirty} onClick={() => p.onSubmit(mine!, '')}>
              Gửi Trưởng phòng
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Trưởng phòng: team nào đã gửi, lần duyệt cuối, cảnh báo thiếu Mã NV. */
export function EvaluationInfo({ view, busy, dirty, onSubmit }: Pick<Props, 'busy' | 'dirty' | 'onSubmit'> & { view: EvaluationView }) {
  const teams = shownTeams(view.teams);
  const noCode = [view.head!, ...teams.flatMap(({ team }) => team.rows)].filter((r) => !r.excluded && !r.employeeCode).length;
  return (
    <>
      <div className="ev-teams">
        {teams.map(({ team, label }) =>
          team.submitted ? (
            <span key={team.id} className="sch-status published">
              {label} đã gửi {dayMonth(team.submitted.at)}
            </span>
          ) : (
            <span key={team.id} className="sch-status">
              {label} chưa gửi
              <button
                type="button"
                className="text-btn"
                aria-label={`Gửi thay ${label}`}
                disabled={busy || dirty}
                onClick={() => onSubmit(team, label)}
              >
                Gửi thay
              </button>
            </span>
          ),
        )}
        {view.approvedAt && (
          <span className="ev-last">
            {view.approvedByName} duyệt lần cuối {dateTime(view.approvedAt)}
          </span>
        )}
      </div>
      {noCode > 0 && (
        <div className="ev-note">{noCode} người chưa có Mã NV. Vẫn duyệt được, ô Mã NV trong Excel sẽ trống.</div>
      )}
    </>
  );
}
