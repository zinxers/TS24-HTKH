import { addDays, daysBetween, type DeptOverview, type IsoDate, type KpiTrend, type MyKpi } from '@ts24-htkh/shared';
import { fmtNumber } from '../../lib/format';

/** Dữ liệu một thẻ số liệu trang chủ (Mốc 8c); thẻ cụ thể chốt theo mockup đã duyệt. */
export interface StatDelta {
  pct: number;
  vs: string;
}
export interface StatCard {
  key: string;
  label: string;
  value: string;
  unit?: 'đ';
  sub: string;
  delta?: StatDelta;
  series?: { values: number[]; label: string };
  meter?: { ratio: number; label: string };
}

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const oneDecimal = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');

/** Ticket từng ngày từ `from` tới `today`; `byDay` chỉ có ngày có báo cáo nên điền 0 cho ngày trống. */
export function dailySeries(byDay: MyKpi['byDay'], from: IsoDate, today: IsoDate): number[] {
  const count = new Map(byDay.map((x) => [x.date, x.count]));
  return Array.from({ length: Math.max(0, daysBetween(from, today) + 1) }, (_, i) => count.get(addDays(from, i)) ?? 0);
}

export function mineCards(mine: MyKpi, from: IsoDate, today: IsoDate): StatCard[] {
  const days = mine.byDay.filter((x) => x.count > 0).length;
  return [
    {
      key: 'mine-month',
      label: 'Ticket kỳ tháng của tôi',
      value: fmtNumber(mine.tongSoLuong),
      sub: days ? `Trung bình ${oneDecimal(mine.tongSoLuong / days)}/ngày có báo cáo` : 'Chưa có báo cáo trong kỳ',
      series: { values: dailySeries(mine.byDay, from, today), label: `Ticket theo ngày từ ${dm(from)}` },
    },
    {
      key: 'mine-today',
      label: 'Hôm nay',
      value: fmtNumber(mine.byDay.find((x) => x.date === today)?.count ?? 0),
      sub: 'Ticket đã gửi hôm nay',
    },
    { key: 'mine-money', label: 'KPI tạm tính kỳ tháng', value: fmtNumber(mine.tongTien), unit: 'đ', sub: 'Theo đơn giá đang áp dụng' },
  ];
}

/** Thẻ tuần: số của tuần trước (kỳ áp chót), vì tuần đang chạy chưa đủ ngày; sparkline cũng bỏ tuần đang chạy cho khớp số. */
export function weekCards(trend: KpiTrend, scope: 'team' | 'dept'): StatCard[] {
  const p = trend.periods.slice(0, -1);
  const prev = p.at(-1);
  const prev2 = p.at(-2);
  const delta = prev && prev2 && prev2.total > 0 ? { pct: Math.round(((prev.total - prev2.total) / prev2.total) * 100), vs: 'tuần trước' } : undefined;
  const cards: StatCard[] = [
    {
      key: `${scope}-week`,
      label: scope === 'team' ? 'Ticket team tuần trước' : 'Ticket phòng tuần trước',
      value: fmtNumber(prev?.total ?? 0),
      sub: delta ? 'so với tuần trước' : '11 tuần đã xong',
      ...(delta && { delta }),
      series: { values: p.map((x) => x.total), label: 'Ticket 11 tuần đã xong' },
    },
  ];
  if (scope === 'team')
    cards.push({
      key: 'team-money',
      label: 'KPI tạm tính team tuần trước',
      value: fmtNumber(prev?.money ?? 0),
      unit: 'đ',
      sub: '11 tuần đã xong',
      series: { values: p.map((x) => x.money), label: 'Tiền KPI 11 tuần đã xong' },
    });
  return cards;
}

export function deptMonthCards(overview: DeptOverview, month: KpiTrend): StatCard[] {
  const { total, money, active, people } = overview.totals;
  return [
    {
      key: 'dept-month',
      label: 'Ticket phòng kỳ tháng',
      value: fmtNumber(total),
      sub: 'Kỳ đang chạy · 6 kỳ tháng',
      series: { values: month.periods.map((x) => x.total), label: 'Ticket 6 kỳ tháng' },
    },
    {
      key: 'dept-money',
      label: 'KPI tạm tính phòng kỳ tháng',
      value: fmtNumber(money),
      unit: 'đ',
      sub: '6 kỳ tháng gần nhất',
      series: { values: month.periods.map((x) => x.money), label: 'Tiền KPI 6 kỳ tháng' },
    },
    {
      key: 'dept-people',
      label: 'Nhân sự đã báo cáo kỳ này',
      value: `${active}/${people}`,
      sub: people > active ? `${people - active} người chưa có báo cáo` : 'Mọi người đã báo cáo',
      meter: { ratio: people ? active / people : 0, label: `${active} trên ${people} người` },
    },
  ];
}
