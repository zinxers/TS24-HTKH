import { cellText, isManager, peakLabel, scheduleDay, type ScheduleDay } from '@ts24-htkh/shared';
import {
  DAYS,
  dayCol,
  ddmm,
  peakWeekdays,
  weekRange,
  ym,
  type ScheduleWorkbookData,
} from './schedule-common';
import { SheetBuilder, colName } from './sheet-builder';

export { scheduleFileName, scheduleSheetName, type ScheduleWorkbookData } from './schedule-common';

const FIRST = 5;
const CELL_STYLE = { 'Làm việc': 7, 'OFF CHIỀU': 9, OFF: 8, 'Nghỉ lễ': 8 } as const;
const ROLE = { head: 'Quản lý (TP)', manager: 'Quản lý (PP)', staff: 'Nhân viên' } as const;
const LEGEND: [keyof typeof CELL_STYLE, string][] = [
  ['Làm việc', '*Làm việc theo giờ hành chính (08h00 - 17h00 T2–T6; 08h00 - 12h00 T7)'],
  ['OFF CHIỀU', '*Nghỉ buổi chiều (13h00 - 17h00) và đi làm sáng Thứ 7 (08h00 - 12h00)'],
  ['OFF', '*Nghỉ Thứ 7 (làm full từ Thứ 2 đến Thứ 6)'],
];
const HOLIDAY_LEGEND: [keyof typeof CELL_STYLE, string] = ['Nghỉ lễ', '*Nghỉ lễ theo quy định'];
const RULE =
  'Quy tắc: Quản lý và Nhân viên luân phiên OFF T7; người làm T7 OFF chiều 1 buổi để đủ 40h. ' +
  'Cao điểm thuế 19–21; iBHXH/iXHD 25–31; Quyết toán thuế 15/03–30/03; OFF chiều tránh ngày cao điểm.';

/** Dựng sheet 1 "Lịch T{m}.{yyyy}" theo bố cục file mẫu T12; đúng cho 4 hoặc 5 tuần. */
export function scheduleSheetXml(xml: string, d: ScheduleWorkbookData): string {
  const { plan } = d;
  const n = plan.weeks.length;
  const b = new SheetBuilder();
  const yCol = colName(4 + 5 * n);
  const zCol = colName(5 + 5 * n);
  const last = 6 + 5 * n;
  const lastCol = colName(last);
  const lastPerson = FIRST + plan.people.length - 1;
  const hol = new Set(d.holidays.map((h) => h.day));
  const isHol = (w: number, day: ScheduleDay) => hol.has(scheduleDay(plan.weeks[w]!, day));
  const fill = (r: number, from: number, to: number, s: number) => {
    for (let c = from; c <= to; c++) b.blank(`${colName(c)}${r}`, s);
  };

  b.text(
    'A1',
    42,
    `BẢNG PHÂN CÔNG LỊCH LÀM VIỆC THÁNG ${plan.month.slice(5, 7)}/${ym(plan.month).y} - P. HTKH`,
  );
  fill(1, 1, last, 30);
  b.row(1, 27);
  b.text('A2', 44, RULE);
  fill(2, 1, last, 30);
  b.row(2, 27.95);
  b.merges.push(`A1:${lastCol}1`, `A2:${lastCol}2`);

  ['STT', 'Team / Quản lý phụ trách', 'Chức vụ', 'Họ và tên'].forEach((t, i) => {
    b.text(`${colName(i)}3`, 38, t);
    b.merges.push(`${colName(i)}3:${colName(i)}4`);
  });
  plan.weeks.forEach((friday, w) => {
    const peaks = peakWeekdays(friday).filter((p) => !isHol(w, p));
    const tag = peaks.length
      ? `\n[Cao điểm ${peaks.map((p) => `T${p + 3} ${ddmm(scheduleDay(friday, p))}`).join(', ')}]`
      : '';
    b.text(
      `${dayCol(w, 0)}3`,
      peaks.length ? 43 : 38,
      `TUẦN ${w + 1} (${weekRange(friday)})${tag}`,
    );
    [39, 39, 39, 40].forEach((s, k) => b.blank(`${dayCol(w, k + 1)}3`, s));
    b.merges.push(`${dayCol(w, 0)}3:${dayCol(w, 4)}3`);
  });
  const totals: [string, string][] = [
    [yCol, 'Số sáng T7\nlàm việc'],
    [zCol, 'Số buổi\nOFF chiều'],
    [lastCol, 'Giờ công\nchuẩn/tuần'],
  ];
  for (const [c, t] of totals) {
    b.text(`${c}3`, 32, t);
    b.merges.push(`${c}3:${c}4`);
  }
  b.row(3, 30.75);

  fill(4, 0, 3, 33);
  plan.weeks.forEach((friday, w) => {
    for (const day of DAYS) {
      const date = scheduleDay(friday, day);
      const label = isHol(w, day) ? null : peakLabel(date);
      b.text(
        `${dayCol(w, day)}4`,
        label ? 2 : 1,
        `Thứ ${day + 3}\n(${ddmm(date)})${label ? `\n[${label}]` : ''}`,
      );
    }
  });
  fill(4, 4 + 5 * n, last, 33);
  b.row(4, 27.75);

  const managerRows: number[] = [];
  plan.people.forEach((p, i) => {
    const r = FIRST + i;
    const mgr = isManager(p);
    if (mgr) managerRows.push(r);
    b.num(`A${r}`, mgr ? 3 : 11, i + 1);
    if (p.teamName) b.text(`B${r}`, 4, p.teamName);
    else b.blank(`B${r}`, 4);
    b.text(`C${r}`, mgr ? 5 : 12, ROLE[p.role]);
    b.text(`D${r}`, mgr ? 6 : 13, p.name);
    p.weeks.forEach((wk, w) => {
      for (const day of DAYS) {
        const t = cellText(wk, day, isHol(w, day));
        b.text(`${dayCol(w, day)}${r}`, CELL_STYLE[t], t);
      }
    });
    const satF = plan.weeks.map((_, w) => `IF(${dayCol(w, 4)}${r}="Làm việc",1,0)`).join('+');
    b.num(`${yCol}${r}`, 10, p.weeks.filter((x) => x.sat).length, satF);
    b.num(
      `${zCol}${r}`,
      10,
      p.weeks.filter((x) => x.pm !== null).length,
      `COUNTIF(E${r}:${dayCol(n - 1, 4)}${r},"OFF CHIỀU")`,
    );
    b.text(`${lastCol}${r}`, 11, '40 giờ');
    b.row(r, 21.95);
  });

  const count = (w: number, day: ScheduleDay, who: (i: number) => boolean) =>
    plan.people.filter((p, i) => who(i) && cellText(p.weeks[w]!, day, isHol(w, day)) === 'Làm việc')
      .length;
  const qs = lastPerson + 1;
  b.text(`A${qs}`, 41, 'Quân số làm việc / trực ca (người)');
  b.blank(`B${qs}`, 36);
  b.blank(`C${qs}`, 36);
  b.blank(`D${qs}`, 37);
  plan.weeks.forEach((_, w) => {
    for (const day of DAYS) {
      const c = dayCol(w, day);
      b.num(
        `${c}${qs}`,
        28,
        count(w, day, () => true),
        `COUNTIF(${c}${FIRST}:${c}${lastPerson},"Làm việc")`,
      );
    }
  });
  const sumOf = (rows: number[], key: 'sat' | 'pm') =>
    rows.reduce(
      (s, r) =>
        s +
        plan.people[r - FIRST]!.weeks.filter((x) => (key === 'sat' ? x.sat : x.pm !== null)).length,
      0,
    );
  const all = plan.people.map((_, i) => FIRST + i);
  b.num(`${yCol}${qs}`, 28, sumOf(all, 'sat'), `SUM(${yCol}${FIRST}:${yCol}${lastPerson})`);
  b.num(`${zCol}${qs}`, 28, sumOf(all, 'pm'), `SUM(${zCol}${FIRST}:${zCol}${lastPerson})`);
  b.text(`${lastCol}${qs}`, 28, '40h/tuần');
  b.row(qs, 23.1);
  b.merges.push(`A${qs}:D${qs}`);

  const ql = qs + 1;
  const heads = plan.people.filter((p) => p.role === 'head').length;
  b.text(
    `A${ql}`,
    35,
    `Số Quản lý trực (${heads} TT + ${managerRows.length - heads} PP) [Yêu cầu = 2 QL sáng T7]`,
  );
  b.blank(`B${ql}`, 36);
  b.blank(`C${ql}`, 36);
  b.blank(`D${ql}`, 37);
  const isMgrRow = (i: number) => managerRows.includes(FIRST + i);
  const sumRefs = (c: string, f: (r: number) => string) =>
    managerRows.length ? managerRows.map(f).join('+') : undefined;
  plan.weeks.forEach((_, w) => {
    for (const day of DAYS) {
      const c = dayCol(w, day);
      b.num(
        `${c}${ql}`,
        27,
        count(w, day, isMgrRow),
        sumRefs(c, (r) => `IF(${c}${r}="Làm việc",1,0)`),
      );
    }
  });
  b.num(
    `${yCol}${ql}`,
    27,
    sumOf(managerRows, 'sat'),
    sumRefs(yCol, (r) => `${yCol}${r}`),
  );
  b.num(
    `${zCol}${ql}`,
    27,
    sumOf(managerRows, 'pm'),
    sumRefs(zCol, (r) => `${zCol}${r}`),
  );
  const ok = plan.weeks.every((_, w) => count(w, 4, isMgrRow) === 2);
  const cond = plan.weeks.map((_, w) => `${dayCol(w, 4)}${ql}=2`).join(',');
  b.str(
    `${lastCol}${ql}`,
    27,
    `IF(AND(${cond}),"Đạt (2 QL/T7)","Chưa đạt")`,
    ok ? 'Đạt (2 QL/T7)' : 'Chưa đạt',
  );
  b.row(ql, 33);
  b.merges.push(`A${ql}:D${ql}`);

  const sign = [colName(last - 5), colName(last - 1)];
  const holCell = plan.weeks.some((_, w) => DAYS.some((day) => day < 4 && isHol(w, day)));
  const legend = holCell ? [...LEGEND, HOLIDAY_LEGEND] : LEGEND;
  legend.forEach(([t, desc], i) => {
    const r = ql + 2 + i;
    b.text(`B${r}`, CELL_STYLE[t], t);
    b.text(`C${r}`, 34, desc);
    fill(r, 3, 10, 30);
    b.merges.push(`C${r}:K${r}`);
    if (i === 1 || i === 2) {
      b.text(
        `${sign[0]}${r}`,
        i === 1 ? 31 : 29,
        i === 1 ? 'Người lập lịch' : 'TP. Hỗ Trợ Khách Hàng',
      );
      fill(r, last - 4, last - 1, 30);
      b.merges.push(`${sign[0]}${r}:${sign[1]}${r}`);
    }
    b.row(r, 20.1);
  });

  const cols =
    '<cols><col min="1" max="1" width="5" style="25" customWidth="1"/><col min="2" max="2" width="28.42578125" style="25" customWidth="1"/>' +
    '<col min="3" max="3" width="14.42578125" style="25" customWidth="1"/><col min="4" max="4" width="30.85546875" style="25" customWidth="1"/>' +
    `<col min="5" max="${4 + 5 * n}" width="10.42578125" style="25" customWidth="1"/>` +
    `<col min="${5 + 5 * n}" max="${6 + 5 * n}" width="11.42578125" style="25" customWidth="1"/>` +
    `<col min="${7 + 5 * n}" max="${7 + 5 * n}" width="12" style="25" customWidth="1"/></cols>`;
  return b
    .apply(xml, `A1:${lastCol}${ql + 1 + legend.length}`)
    .replace(/<cols>[\s\S]*?<\/cols>/, () => cols);
}
