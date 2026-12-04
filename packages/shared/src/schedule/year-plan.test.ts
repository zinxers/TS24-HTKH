import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../date';
import type { Holiday } from '../holiday';
import { yearSchema } from '../schemas/schedule';
import { isPeak } from './peak';
import { allowedDays } from './pm-assign';
import { scheduleDay } from './plan';
import { yearPlanRange, yearPlanRows } from './year-plan';

const hol = (day: string, name = 'Lễ thử'): Holiday => ({ day: day as IsoDate, name });

describe('yearPlanRange', () => {
  it('thứ Hai tuần đầu tháng 1 → thứ Bảy tuần cuối tháng 12', () => {
    expect(yearPlanRange(2027)).toEqual({ from: '2026-12-28', to: '2028-01-01' });
  });
});

describe('yearPlanRows', () => {
  const rows = yearPlanRows(2027, []);

  it('2027 không lễ: 16 tuần đặc biệt + 1 dòng tháng 9', () => {
    expect(rows.map((r) => r.month)).toEqual([
      '01', '02', '02', '03', '03', '04', '05', '05', '06', '07', '08', '08', '09', '10', '11', '11', '12',
    ]);
  });

  it('tháng không có tuần đặc biệt: dòng quy định chung', () => {
    expect(rows.find((r) => r.month === '09')).toEqual({
      month: '09',
      peak: 'Không có',
      offer: 'Chiều thứ Sáu liền trước ngày trực thứ Bảy.',
      staff: '50% nhân sự trực sáng thứ Bảy.',
      lead: 'TP/PP luân phiên; ít nhất 02 Quản lý/buổi.',
      note: 'Theo quy định chung.',
    });
  });

  it('tháng 2: một ngày cao điểm và hai ngày cao điểm', () => {
    const feb = rows.filter((r) => r.month === '02');
    expect(feb[0]).toEqual({
      month: '02',
      peak: 'Tuần 3: 19/02/2027 (Cao điểm thuế)',
      offer: 'Nghỉ luân phiên chiều 16, 17 hoặc 18/02 (04 giờ/người).',
      staff: 'Đủ nhân sự ngày cao điểm; 50% trực sáng thứ Bảy.',
      lead: 'TP/PP nghỉ bù không trùng nhau; ít nhất 02 Quản lý/buổi.',
      note: 'Đề xuất điều chỉnh.',
    });
    expect(feb[1]).toMatchObject({
      peak: 'Tuần 4: 25–26/02/2027 (Cao điểm iBHXH/iXHD)',
      offer: 'Nghỉ luân phiên chiều 23 hoặc 24/02 (04 giờ/người).',
    });
  });

  it('T3–T5 đều cao điểm: nghỉ bù trùng cao điểm', () => {
    expect(rows.find((r) => r.month === '03')).toMatchObject({
      peak: 'Tuần 3: 16–19/03/2027 (Quyết toán thuế)',
      offer:
        'Nghỉ luân phiên chiều 16, 17 hoặc 18/03 (04 giờ/người). Ngày nghỉ bù trùng cao điểm, bố trí đủ người.',
    });
  });

  it('lễ đầu năm: khoảng ngày ghi đủ hai năm', () => {
    const r = yearPlanRows(2027, [hol('2027-01-01', 'Tết Dương lịch')]);
    expect(r).toHaveLength(18);
    expect(r[0]).toMatchObject({
      month: '01',
      peak: 'Tuần 1: 29/12/2026–01/01/2027 (Nghỉ lễ: Tết Dương lịch)',
      offer:
        'Nghỉ luân phiên chiều 29, 30 hoặc 31/12 (04 giờ/người). Ngày nghỉ bù trùng cao điểm, bố trí đủ người.',
      staff: '50% trực sáng thứ Bảy.',
      note: 'Đề xuất điều chỉnh.',
    });
  });

  it('khoảng khác tháng cùng năm', () => {
    const r = yearPlanRows(2027, [hol('2027-10-01')]);
    expect(r.find((x) => x.month === '10')!.peak).toBe('Tuần 1: 28/09–01/10/2027 (Nghỉ lễ: Lễ thử)');
  });

  it('một ngày nghỉ bù', () => {
    const r = yearPlanRows(2027, [hol('2027-04-02')]);
    expect(r.find((x) => x.month === '04')).toMatchObject({
      peak: 'Tuần 1: 02/04/2027 (Nghỉ lễ: Lễ thử)',
      offer: 'Nghỉ luân phiên chiều 01/04 (04 giờ/người).',
    });
  });

  it('T6 vừa lễ vừa cao điểm: tính là lễ', () => {
    const r = yearPlanRows(2027, [hol('2027-02-19')]);
    expect(r.find((x) => x.month === '02')).toMatchObject({
      peak: 'Tuần 3: 19/02/2027 (Nghỉ lễ: Lễ thử)',
      staff: '50% trực sáng thứ Bảy.',
    });
  });

  it('T3–T5 đều lễ, T7 lễ', () => {
    const tet = ['2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13'].map((d) =>
      hol(d, 'Tết Nguyên đán'),
    );
    expect(yearPlanRows(2027, tet).find((x) => x.month === '02')).toMatchObject({
      peak: 'Tuần 2: 09–12/02/2027 (Nghỉ lễ: Tết Nguyên đán)',
      offer: 'Nghỉ lễ, không nghỉ bù chiều.',
      note: 'Đề xuất điều chỉnh. T7 13/02 trùng lễ.',
    });
  });

  it('ngày nghỉ bù khớp allowedDays của lịch tháng', () => {
    const fridays = [
      '2027-01-29', '2027-02-19', '2027-02-26', '2027-03-19', '2027-03-26', '2027-04-30', '2027-05-21',
      '2027-05-28', '2027-06-25', '2027-07-30', '2027-08-20', '2027-08-27', '2027-10-29', '2027-11-19',
      '2027-11-26', '2027-12-31',
    ] as IsoDate[];
    const expected = fridays.map((f) => {
      const days = allowedDays(f, new Set()).map((d) => scheduleDay(f, d));
      const sameMonth = days.every((d) => d.slice(5, 7) === days[0]!.slice(5, 7));
      const parts = days.map((d) => (sameMonth ? d.slice(8, 10) : `${d.slice(8, 10)}/${d.slice(5, 7)}`));
      if (sameMonth) parts[parts.length - 1] += `/${days[0]!.slice(5, 7)}`;
      const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} hoặc ${parts[parts.length - 1]}` : parts[0];
      const extra = days.some(isPeak) ? ' Ngày nghỉ bù trùng cao điểm, bố trí đủ người.' : '';
      return `Nghỉ luân phiên chiều ${list} (04 giờ/người).${extra}`;
    });
    expect(rows.filter((r) => r.month !== '09').map((r) => r.offer)).toEqual(expected);
  });
});

describe('yearSchema', () => {
  it('nhận năm 2026–2100', () => {
    expect(yearSchema.parse('2027')).toBe(2027);
  });
  it.each(['2025', '2101', '20x7'])('từ chối %s', (y) => {
    const r = yearSchema.safeParse(y);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Năm không hợp lệ');
  });
});
