import { DEFAULT_KPI_RATES, KENH, MAX_RATE, type IsoDate } from '@ts24-htkh/shared';
import { checkHeader, dataRows, normEmail, parseSheetDate, parseVnTimestamp } from './cells';
import { HEADERS, type HolidayIn, type RateIn, type Reject } from './model';

const BASE = '2000-01-01' as IsoDate;

export function mapRates(matrix: string[][] | undefined): { rates: RateIn[]; rejects: Reject[] } {
  let rates: RateIn[] = KENH.map((kenh) => ({ effectiveFrom: BASE, kenh, amount: DEFAULT_KPI_RATES[kenh], byEmail: null, row: 0 }));
  const rejects: Reject[] = [];
  if (!matrix || matrix.length === 0) return { rates, rejects };
  checkHeader('DON_GIA', matrix[0] ?? [], HEADERS.RATES);
  const seen = new Set<string>();
  for (const { row, cells } of dataRows(matrix)) {
    const c = (i: number) => (cells[i] ?? '').trim();
    const day = parseSheetDate(c(0));
    const amounts = KENH.map((_, i) => c(i + 1));
    const bad = amounts.some((a) => !/^\d+$/.test(a) || Number(a) > MAX_RATE);
    const reason = !day ? 'Ngày áp dụng không đọc được' : seen.has(day) ? 'Ngày áp dụng trùng' : bad ? 'Đơn giá không hợp lệ' : null;
    if (reason || !day) { rejects.push({ tab: 'DON_GIA', row, reason: reason ?? '' }); continue; }
    seen.add(day);
    if (day === BASE) rates = rates.filter((r) => r.effectiveFrom !== BASE);
    const byEmail = normEmail(c(KENH.length + 1)) || null;
    KENH.forEach((kenh, i) => rates.push({ row, effectiveFrom: day, kenh, amount: Number(amounts[i]), byEmail }));
  }
  return { rates, rejects };
}

export function mapHolidays(matrix: string[][] | undefined): { holidays: HolidayIn[]; rejects: Reject[] } {
  const holidays: HolidayIn[] = [];
  const rejects: Reject[] = [];
  if (!matrix || matrix.length === 0) return { holidays, rejects };
  checkHeader('NGAY_NGHI', matrix[0] ?? [], HEADERS.HOLIDAYS);
  const seen = new Set<string>();
  for (const { row, cells } of dataRows(matrix)) {
    const c = (i: number) => (cells[i] ?? '').trim();
    const day = parseSheetDate(c(0));
    const createdAt = parseVnTimestamp(c(3));
    const name = c(1);
    const reason = !day ? 'Ngày không đọc được'
      : name.length < 1 || name.length > 100 ? 'Tên ngày nghỉ phải từ 1 đến 100 ký tự'
        : !createdAt ? 'Thời điểm không đọc được'
          : !c(2) ? 'Người thêm trống'
          : seen.has(day) ? 'Ngày nghỉ trùng'
            : null;
    if (reason || !day || !createdAt) { rejects.push({ tab: 'NGAY_NGHI', row, reason: reason ?? '' }); continue; }
    seen.add(day);
    holidays.push({ row, day, name, byEmail: normEmail(c(2)), createdAt });
  }
  return { holidays, rejects };
}
