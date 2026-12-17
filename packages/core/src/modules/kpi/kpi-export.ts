import { KENH, PHAN_LOAI, type MyKpi, type MyKpiItem, type TeamKpi } from '@ts24-htkh/shared';
import type { TableSheet } from '@ts24-htkh/xlsx-report';

export type TeamItem = MyKpiItem & { fullName: string };

const vnStamp = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** `dd/MM/yyyy HH:mm` giờ VN. */
function stamp(iso: string): string {
  const p = Object.fromEntries(vnStamp.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

const ITEM_TAIL = ['Ticket', 'Kênh - Tình trạng', 'Phân loại Ticket', 'Nội dung hỗ trợ', 'Đơn giá (đ)'];
const itemTail = (i: MyKpiItem) => [i.ticket, i.kenh, i.phanLoai, i.noiDung, i.amount];

export function myKpiSheets(kpi: MyKpi): TableSheet[] {
  return [
    {
      name: 'Dòng đã gửi',
      header: ['Thời điểm', ...ITEM_TAIL],
      rows: kpi.items.map((i) => [stamp(i.createdAt), ...itemTail(i)]),
      widths: [18, 16, 24, 28, 50, 14],
    },
  ];
}

export function teamKpiSheets(report: TeamKpi, items: TeamItem[]): TableSheet[] {
  const line = (name: string, r: Pick<TeamKpi['rows'][number], 'byKenh' | 'byPhanLoai' | 'total' | 'money'>) => [
    name,
    ...KENH.map((k) => r.byKenh[k]),
    ...PHAN_LOAI.map((p) => r.byPhanLoai[p]),
    r.total,
    r.money,
  ];
  return [
    {
      name: 'Tổng hợp',
      header: ['Họ tên', ...KENH, ...PHAN_LOAI, 'Tổng', 'Thành tiền (đ)'],
      rows: [...report.rows.map((r) => line(r.fullName, r)), line('Tổng cộng', report.totals)],
    },
    {
      name: 'Chi tiết',
      header: ['Thời điểm', 'Họ tên', ...ITEM_TAIL],
      rows: items.map((i) => [stamp(i.createdAt), i.fullName, ...itemTail(i)]),
      widths: [18, 24, 16, 24, 28, 50, 14],
    },
  ];
}
