// Ngày lễ (spec Mốc 10b mục 4). Mỗi dòng một ngày; giao diện gộp thành đợt.
import { type IsoDate, addDays, daysBetween } from './date';

export interface Holiday {
  day: IsoDate;
  name: string;
}

export interface HolidayGroup {
  from: IsoDate;
  to: IsoDate;
  name: string;
  days: number;
}

/** Mọi ngày từ `from` đến `to` (mặc định = `from`), tính cả hai đầu. */
export function holidayDays(from: IsoDate, to: IsoDate = from): IsoDate[] {
  const out: IsoDate[] = [];
  for (let i = 0; i <= daysBetween(from, to); i++) out.push(addDays(from, i));
  return out;
}

/** Gộp các ngày liền nhau cùng tên thành đợt. Đầu vào đã sắp theo ngày. */
export function holidayGroups(list: Holiday[]): HolidayGroup[] {
  const out: HolidayGroup[] = [];
  for (const h of list) {
    const last = out[out.length - 1];
    if (last && last.name === h.name && addDays(last.to, 1) === h.day) {
      last.to = h.day;
      last.days++;
    } else out.push({ from: h.day, to: h.day, name: h.name, days: 1 });
  }
  return out;
}

const vn = (d: IsoDate): string => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** Nhãn đợt nghỉ, chép từ hệ thống cũ (`Pure.js` `holidayLabel`). `short`: bỏ năm của ngày đầu khi cùng năm. */
export function holidayLabel(g: HolidayGroup, short = false): string {
  let a = vn(g.from);
  const b = vn(g.to);
  if (g.days === 1) return `${a} · ${g.name}`;
  if (short && a.slice(-4) === b.slice(-4)) a = a.slice(0, 5);
  return `${a} → ${b} · ${g.name} (${g.days} ngày)`;
}
