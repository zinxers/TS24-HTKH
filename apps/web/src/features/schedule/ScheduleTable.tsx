'use client';

import {
  addDays,
  cellText,
  isManager,
  isPeak,
  scheduleDay,
  type IsoDate,
  type ScheduleDay,
  type SchedulePerson,
  type SchedulePlan,
} from '@ts24-htkh/shared';
import { Fragment, type CSSProperties } from 'react';

const DAYS: ScheduleDay[] = [0, 1, 2, 3, 4];
const ROLE: Record<SchedulePerson['role'], string> = {
  head: 'Quản lý (TP)',
  manager: 'Quản lý (PP)',
  staff: 'Nhân viên',
};
const CLS = { 'Làm việc': 'w', 'OFF CHIỀU': 'p', OFF: 'o', 'Nghỉ lễ': 'h' } as const;
const W = { name: 190, role: 110, day: 84, tot: 84 };

export const ddmm = (d: IsoDate): string => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** id ô để khung cảnh báo cuộn và focus tới. */
export const cellId = (userId: string, week: number, day: ScheduleDay) =>
  `sch-${userId}-${week}-${day}`;
export const headId = (week: number, day: ScheduleDay) => `sch-h-${week}-${day}`;

interface Props {
  plan: SchedulePlan;
  label: string;
  /** Có thì ô là nút bấm để sửa (Trưởng phòng, bản nháp). */
  onToggle?: (userId: string, week: number, day: ScheduleDay) => void;
}

/** Bảng lịch như sheet 1 file mẫu: Họ tên dính trái, dòng nhóm team, 2 dòng tổng. */
export function ScheduleTable({ plan, label, onToggle }: Props) {
  const cols = plan.weeks.length * 5;
  const minWidth = W.name + W.role + cols * W.day + 2 * W.tot;
  const working = (week: number, day: ScheduleDay, who: SchedulePerson[]) =>
    who.filter((p) => cellText(p.weeks[week]!, day) === 'Làm việc').length;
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
    <div className="sch-wrap">
      <table
        className="sch-table"
        aria-label={`Lịch làm việc ${label}`}
        // Dưới 768px ẩn cột Chức vụ và thu cột Họ tên (schedule.css).
        style={
          {
            '--sch-min': `${minWidth}px`,
            '--sch-min-narrow': `${minWidth - W.role - 60}px`,
          } as CSSProperties
        }
      >
        <colgroup>
          <col className="c-nm" style={{ width: W.name }} />
          <col className="c-role" style={{ width: W.role }} />
          {Array.from({ length: cols }, (_, i) => (
            <col key={i} style={{ width: W.day }} />
          ))}
          <col style={{ width: W.tot }} />
          <col style={{ width: W.tot }} />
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
                  T{d + 3} {ddmm(scheduleDay(f, d))}
                  {isPeak(scheduleDay(f, d)) && <span className="pk">cao điểm</span>}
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
              <tr className={isManager(p) ? 'mgr' : undefined}>
                <th scope="row" className="nm">
                  {p.name}
                </th>
                <td className="role">{ROLE[p.role]}</td>
                {plan.weeks.map((f, w) => {
                  const wk = p.weeks[w]!;
                  const bad = wk.sat !== (wk.pm !== null);
                  return DAYS.map((d) => {
                    const text = cellText(wk, d);
                    return (
                      <td
                        key={`${w}-${d}`}
                        className={`${CLS[text]}${bad && d === 4 ? ' bad' : ''}`}
                      >
                        {onToggle ? (
                          <button
                            type="button"
                            id={cellId(p.userId, w, d)}
                            aria-label={`${p.name}, Thứ ${d + 3} ${ddmm(scheduleDay(f, d))}: ${text}`}
                            onClick={() => onToggle(p.userId, w, d)}
                          >
                            {text}
                          </button>
                        ) : (
                          text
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

export function ScheduleLegend() {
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
    </p>
  );
}
