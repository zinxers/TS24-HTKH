import { isManager, peakLabel, scheduleDay, scheduleMonthShift } from '@ts24-htkh/shared';
import {
  DAYS,
  dayCol,
  peakWeekdays,
  weekRange,
  ym,
  type ScheduleWorkbookData,
} from './schedule-common';
import { SheetBuilder, colName } from './sheet-builder';

const FIRST = 5; // dòng người đầu tiên ở sheet 1

/** Vị trí khối 3 (phân bổ OFF chiều) để biểu đồ trỏ đúng dòng. */
export function summaryBlock3(weeks: number, people: number) {
  const title = FIRST + weeks + 2 + 2 + people + 2;
  return { title, header: title + 1, first: title + 2, last: title + 1 + weeks };
}

/**
 * Dựng sheet 2 "Đối chiếu Team & Xoay tua": 3 khối như file mẫu T12.
 * Mọi số là công thức tham chiếu sheet 1 (`sheetName`), ghi kèm giá trị đã tính.
 */
export function scheduleSummarySheetXml(
  xml: string,
  d: ScheduleWorkbookData,
  sheetName: string,
): string {
  const { plan } = d;
  const n = plan.weeks.length;
  const ref = `'${sheetName}'!`;
  const lastPerson = FIRST + plan.people.length - 1;
  const { y, m } = ym(plan.month);
  const mm = plan.month.slice(5, 7);
  const b = new SheetBuilder();
  const managers = plan.people.filter(isManager);
  const offCount = (w: number, day: number) =>
    plan.people.filter((p) => p.weeks[w]!.pm === day).length;
  const yCol = colName(4 + 5 * n);
  const zCol = colName(5 + 5 * n);

  b.text(
    'A1',
    42,
    `ĐỐI CHIẾU XOAY TUA TUẦN TỰ, QUẢN LÝ TRỰC T7 & CHIA ĐỀU THEO TEAM - THÁNG ${mm}/${y}`,
  );
  for (let c = 1; c <= 8; c++) b.blank(`${colName(c)}1`, 30);
  b.row(1, 27);
  b.merges.push('A1:I1');

  const prevM = Number(scheduleMonthShift(plan.month, -1).slice(5, 7));
  b.text('A3', 14, `1. TỔNG HỢP THEO TUẦN (ĐỐI CHIẾU VỚI TUẦN CUỐI THÁNG ${prevM})`);
  b.row(3, 21.95);
  [
    'Tuần làm việc',
    'QL trực sáng T7 (2 QL)',
    'QL nghỉ T7 (2 QL)',
    'Tổng người trực T7',
    'OFF chiều T3',
    'OFF chiều T4',
    'OFF chiều T5',
    'OFF chiều T6',
    'Xử lý cao điểm & xoay tua',
  ].forEach((t, i) => b.text(`${colName(i)}4`, 26, t));
  b.row(4, 24.95);
  plan.weeks.forEach((friday, w) => {
    const r = FIRST + w;
    const end = w === n - 1;
    const sat = dayCol(w, 4);
    b.text(`A${r}`, end ? 18 : 15, `Tuần ${w + 1} (${weekRange(friday)})`);
    b.text(
      `B${r}`,
      end ? 19 : 16,
      managers
        .filter((p) => p.weeks[w]!.sat)
        .map((p) => p.name)
        .join(', '),
    );
    b.text(
      `C${r}`,
      end ? 19 : 16,
      managers
        .filter((p) => !p.weeks[w]!.sat)
        .map((p) => p.name)
        .join(', '),
    );
    const working = plan.people.filter((p) => p.weeks[w]!.sat).length;
    b.str(
      `D${r}`,
      end ? 20 : 17,
      `COUNTIF(${ref}${sat}${FIRST}:${sat}${lastPerson},"Làm việc")&" người"`,
      `${working} người`,
    );
    for (let day = 0; day < 4; day++) {
      const c = dayCol(w, day);
      b.num(
        `${colName(4 + day)}${r}`,
        end ? 20 : 17,
        offCount(w, day),
        `COUNTIF(${ref}${c}${FIRST}:${c}${lastPerson},"OFF CHIỀU")`,
      );
    }
    const labels = [...new Set(DAYS.flatMap((day) => peakLabel(scheduleDay(friday, day)) ?? []))];
    const moved = plan.people.filter(
      (p, i) => (d.planned[i]?.[w] ?? null) !== p.weeks[w]!.pm,
    ).length;
    const note = [...labels, ...(moved ? [`đổi ngày OFF chiều: ${moved} người`] : [])].join('; ');
    b.text(`I${r}`, end ? 19 : 16, note || '—');
    b.row(r, 23.1);
  });

  const t2 = FIRST + n + 2;
  b.text(`A${t2}`, 14, '2. CHI TIẾT TỪNG NHÂN SỰ (XOAY TUA T7 & SỐ BUỔI OFF CHIỀU)');
  b.row(t2, 21.95);
  [
    'STT',
    'Team / Quản lý phụ trách',
    'Chức vụ',
    'Họ và tên',
    d.prevLastSatLabel ?? 'T7 tháng trước',
    `Số sáng T7 LV (T${m})`,
    `Số T7 OFF (T${m})`,
    'Số buổi OFF chiều',
    'Kiểm tra cân bằng',
  ].forEach((t, i) => b.text(`${colName(i)}${t2 + 1}`, 26, t));
  b.row(t2 + 1, 24.95);
  plan.people.forEach((p, i) => {
    const r = t2 + 2 + i;
    const src = FIRST + i;
    const end = i === plan.people.length - 1;
    const sat = p.weeks.filter((x) => x.sat).length;
    const pm = p.weeks.filter((x) => x.pm !== null).length;
    const s = end ? [17, 16, 17, 16, 17] : [21, 22, 23, 6, 21];
    b.num(`A${r}`, s[0]!, i + 1, `${ref}A${src}`);
    if (p.teamName) b.text(`B${r}`, s[1]!, p.teamName);
    else b.blank(`B${r}`, s[1]!);
    b.text(
      `C${r}`,
      s[2]!,
      p.role === 'head' ? 'Quản lý (TP)' : p.role === 'manager' ? 'Quản lý (PP)' : 'Nhân viên',
    );
    b.text(`D${r}`, s[3]!, p.name);
    const prev = d.prevLastSat[p.userId];
    if (prev === undefined) b.blank(`E${r}`, s[4]!);
    else b.text(`E${r}`, s[4]!, prev ? 'Làm việc' : 'OFF');
    b.num(`F${r}`, s[4]!, sat, `${ref}${yCol}${src}`);
    b.num(`G${r}`, s[4]!, n - sat, `${n}-F${r}`);
    b.num(`H${r}`, s[4]!, pm, `${ref}${zCol}${src}`);
    b.str(
      `I${r}`,
      s[4]!,
      `IF(F${r}=H${r},"OK (40h/tuần)","Lệch")`,
      sat === pm ? 'OK (40h/tuần)' : 'Lệch',
    );
    b.row(r, 20.1);
  });

  const { title, header, first } = summaryBlock3(n, plan.people.length);
  b.text(`A${title}`, 14, `3. PHÂN BỔ SỐ NGƯỜI OFF CHIỀU THEO NGÀY TRONG TUẦN (THÁNG ${mm}/${y})`);
  b.row(title, 21.95);
  ['Tuần', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6'].forEach((t, i) =>
    b.text(`${colName(i)}${header}`, 24, t),
  );
  b.row(header);
  plan.weeks.forEach((friday, w) => {
    const r = first + w;
    const tag = peakWeekdays(friday).length ? ' [Cao điểm]' : '';
    b.text(`A${r}`, 16, `Tuần ${w + 1} (${weekRange(friday, '-')})${tag}`);
    for (let day = 0; day < 4; day++) {
      const c = dayCol(w, day);
      b.num(
        `${colName(1 + day)}${r}`,
        17,
        offCount(w, day),
        `COUNTIF(${ref}${c}${FIRST}:${c}${lastPerson},"OFF CHIỀU")`,
      );
    }
    b.row(r, tag ? 28.5 : undefined);
  });
  return b.apply(xml, `A1:I${first + n - 1}`);
}
