'use client';

import {
  addDays,
  cellText,
  isManager,
  isPeak,
  scheduleDay,
  type Holiday,
  type IsoDate,
  type ScheduleDay,
  type SchedulePerson,
  type SchedulePlan,
} from '@ts24-htkh/shared';
import { Fragment, type CSSProperties } from 'react';
import { useCellGrid } from './useCellGrid';

const DAYS: ScheduleDay[] = [0, 1, 2, 3, 4];
const ROLE: Record<SchedulePerson['role'], string> = {
  head: 'Quản lý (TP)',
  manager: 'Quản lý (PP)',
  staff: 'Nhân viên',
};
const CLS = { 'Làm việc': 'w', 'OFF CHIỀU': 'p', OFF: 'o', 'Nghỉ lễ': 'h' } as const;
/** Chữ trong ô khi bảng gọn (schedule.css, từ 1024px): cả tháng vừa khung. */
const SHORT = { 'Làm việc': 'Làm', 'OFF CHIỀU': '½', OFF: 'OFF', 'Nghỉ lễ': 'Lễ' } as const;
const W = { name: 180, role: 92, day: 76, tot: 76 };

export const ddmm = (d: IsoDate): string => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** id ô để khung cảnh báo cuộn và focus tới. */
export const cellId = (userId: string, week: number, day: ScheduleDay) =>
  `sch-${userId}-${week}-${day}`;
export const headId = (week: number, day: ScheduleDay) => `sch-h-${week}-${day}`;

interface Props {
  plan: SchedulePlan;
  label: string;
  /** Ngày lễ trong các tuần của tháng (`ScheduleView.holidays`). */
  holidays?: Holiday[];
  /** Có thì ô là nút bấm để sửa (Trưởng phòng, bản nháp). */
  onToggle?: (userId: string, week: number, day: ScheduleDay) => void;
  /** Ô đã sửa chưa lưu (khóa `cellId`). */
  edited?: Set<string>;
  /** Người đang xem: hàng của họ được làm nổi. */
  meId?: string;
}

/** Bảng lịch như sheet 1 file mẫu: Họ tên dính trái, dòng nhóm team, 2 dòng tổng. */
export function ScheduleTable({ plan, label, holidays = [], onToggle, edited, meId }: Props) {
  const grid = useCellGrid(!!onToggle);
  const cols = plan.weeks.length * 5;
  const minWidth = W.name + W.role + cols * W.day + 2 * W.tot;
  const hol = new Map(holidays.map((h) => [h.day, h.name]));
  const isHol = (f: IsoDate, d: ScheduleDay) => hol.has(scheduleDay(f, d));
  // Tuần có ngày lễ (thứ Hai → thứ Bảy) không xét lệch 40h, như checkSchedulePlan.
  const holWeek = plan.weeks.map((f) => [0, 1, 2, 3, 4, 5].some((i) => hol.has(addDays(f, i - 4))));
  const working = (week: number, day: ScheduleDay, who: SchedulePerson[]) =>
    who.filter((p) => cellText(p.weeks[week]!, day, isHol(plan.weeks[week]!, day)) === 'Làm việc')
      .length;
  const totals = (name: string, who: SchedulePerson[]) => (
    <tr className="tot">
      <th scope="row" className="nm">
        {name}
      </th>
      <td className="role" />
      {plan.weeks.map((_, w) => DAYS.map((d) => <td key={`${w}-${d}`}>{working(w, d, who)}</td>))}
      <td />
      <td />
    </tr>
  );

  return (
    <div className="sch-wrap" role="region" aria-label={`Khung cuộn lịch ${label}`} tabIndex={0}>
      <table
        {...grid}
        className="sch-table"
        aria-label={`Lịch làm việc ${label}`}
        // Dưới 768px ẩn cột Chức vụ và thu cột Họ tên (schedule.css).
        style={
          {
            '--sch-min': `${minWidth}px`,
            '--sch-min-fit': `${168 + cols * 34 + 96}px`,
            '--sch-min-narrow': `${minWidth - W.role - 60}px`,
          } as CSSProperties
        }
      >
        <colgroup>
          <col className="c-nm" style={{ width: W.name }} />
          <col className="c-role" style={{ width: W.role }} />
          {Array.from({ length: cols }, (_, i) => (
            <col key={i} className="c-day" style={{ width: W.day }} />
          ))}
          <col className="c-tot" style={{ width: W.tot }} />
          <col className="c-tot" style={{ width: W.tot }} />
        </colgroup>
        <thead>
          <tr className="grp">
            <th rowSpan={2} scope="col" className="nm">
              Họ tên
            </th>
            <th rowSpan={2} scope="col" className="role">
              Chức vụ
            </th>
            {plan.weeks.map((f, w) => (
              <th key={f} colSpan={5} scope="colgroup">
                TUẦN {w + 1} ({ddmm(addDays(f, -4))} - {ddmm(addDays(f, 1))})
                {DAYS.some((d) => isPeak(scheduleDay(f, d))) && (
                  <span className="pk">Cao điểm</span>
                )}
              </th>
            ))}
            <th rowSpan={2} scope="col">
              Số T7 làm
            </th>
            <th rowSpan={2} scope="col">
              Số buổi OFF chiều
            </th>
          </tr>
          <tr>
            {plan.weeks.map((f, w) =>
              DAYS.map((d) => (
                <th key={`${w}-${d}`} id={headId(w, d)} tabIndex={-1} scope="col">
                  T{d + 3}{' '}
                  <span className="dm">
                    {scheduleDay(f, d).slice(8, 10)}
                    <span className="mm">/{scheduleDay(f, d).slice(5, 7)}</span>
                  </span>
                  {isHol(f, d) ? (
                    <span className="hl" title={hol.get(scheduleDay(f, d))}>
                      Lễ · {hol.get(scheduleDay(f, d))}
                    </span>
                  ) : (
                    isPeak(scheduleDay(f, d)) && <span className="pk">cao điểm</span>
                  )}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {plan.people.map((p, i) => (
            <Fragment key={p.userId}>
              {p.teamName && p.teamName !== plan.people[i - 1]?.teamName && (
                <tr className="team">
                  <td colSpan={cols + 4}>
                    <span>{p.teamName}</span>
                  </td>
                </tr>
              )}
              <tr className={[isManager(p) && 'mgr', p.userId === meId && 'me'].filter(Boolean).join(' ') || undefined}>
                <th scope="row" className="nm">
                  {p.name}
                  {p.userId === meId && <> <span className="you">(bạn)</span></>}
                </th>
                <td className="role">{ROLE[p.role]}</td>
                {plan.weeks.map((f, w) => {
                  const wk = p.weeks[w]!;
                  const bad = !holWeek[w] && wk.sat !== (wk.pm !== null);
                  return DAYS.map((d) => {
                    const text = cellText(wk, d, isHol(f, d));
                    const id = cellId(p.userId, w, d);
                    const off40 = bad && d === 4;
                    const changed = !!edited?.has(id);
                    return (
                      <td
                        key={`${w}-${d}`}
                        // Ô Nghỉ lễ không bấm được; giữ id để cảnh báo cuộn tới.
                        id={onToggle && text === 'Nghỉ lễ' ? id : undefined}
                        tabIndex={onToggle && text === 'Nghỉ lễ' ? -1 : undefined}
                        data-s={onToggle && text !== 'Nghỉ lễ' ? undefined : SHORT[text]}
                        className={`${CLS[text]}${off40 ? ' bad' : ''}${changed ? ' edited' : ''}`}
                      >
                        {onToggle && text !== 'Nghỉ lễ' ? (
                          <button
                            type="button"
                            id={id}
                            data-s={SHORT[text]}
                            tabIndex={-1} // useCellGrid chọn một ô nhận Tab
                            aria-label={`${p.name}, Thứ ${d + 3} ${ddmm(scheduleDay(f, d))}: ${text}${off40 ? ', lệch 40h' : ''}${changed ? ', đã sửa' : ''}`}
                            onClick={() => onToggle(p.userId, w, d)}
                          >
                            {text}
                          </button>
                        ) : (
                          <>
                            {text}
                            {off40 && <span className="visually-hidden">, lệch 40h</span>}
                          </>
                        )}
                      </td>
                    );
                  });
                })}
                <td>{p.weeks.filter((w) => w.sat).length}</td>
                <td>{p.weeks.filter((w) => w.pm !== null).length}</td>
              </tr>
            </Fragment>
          ))}
        </tbody>
        <tfoot>
          {totals('Quân số làm việc', plan.people)}
          {totals('Số Quản lý có mặt', plan.people.filter(isManager))}
        </tfoot>
      </table>
    </div>
  );
}

/** `editing`: bản nháp đang sửa được, thêm chú giải ô chưa lưu. */
export function ScheduleLegend({ editing }: { editing?: boolean }) {
  return (
    <p className="sch-legend">
      <span>
        <i className="w" /> Làm việc (08 - 17h, T7 08 - 12h)
      </span>
      <span>
        <i className="p" /> OFF CHIỀU (nghỉ 13 - 17h)
      </span>
      <span>
        <i className="o" /> OFF T7
      </span>
      <span>
        <i className="h" /> Nghỉ lễ
      </span>
      <span>
        <i className="bad" /> Lệch 40h: làm T7 thì phải OFF 1 buổi chiều, và ngược lại
      </span>
      {editing && (
        <>
          <span>
            <span className="u">Gạch chân</span> Đã sửa, chưa lưu
          </span>
          <span className="sch-keys">Phím mũi tên để di chuyển, Enter để đổi ca</span>
        </>
      )}
    </p>
  );
}
