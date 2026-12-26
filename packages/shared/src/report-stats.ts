import type { ReportType } from './period';
import { REPORT_FIELDS, type ReportField } from './report';

export interface TeamNote {
  name: string;
  fields: Record<string, string>;
}
export interface DeptStats {
  /** Chỉ chứa ô có kết quả; ô vắng mặt thì giữ nguyên chữ Cả phòng. */
  values: Record<string, string>;
  /** Chỉ ô trung bình: team bị bỏ khỏi phép tính, theo thứ tự ô rồi thứ tự team. */
  missing: { label: string; teams: string[] }[];
}

const PERCENT = /^(\d+(?:[.,]\d+)?)\s*(%?)$/;
const HOURS = /^(\d+(?:[.,]\d+)?)\s*(?:h|giờ|tiếng)?$/i;
const MINUTES = /^(\d+(?:[.,]\d+)?)\s*(?:phút|ph|p|m)$/i;
const HOURS_MINUTES = /^(\d+)\s*(?:h|giờ|tiếng)\s*(\d+)\s*(?:phút|ph|p|m)?$/i;

const num = (s: string) => Number(s.replace(',', '.'));

/** null: không đọc được. */
const READ: Record<NonNullable<ReportField['stat']>, (s: string) => number | null> = {
  percent: (s) => {
    const m = PERCENT.exec(s);
    if (!m) return null;
    const n = num(m[1]!);
    // Thiếu "%" mà không quá 1 thì có thể là tỷ lệ (0.98), không đoán.
    return n > 100 || (!m[2] && n > 0 && n <= 1) ? null : n;
  },
  hours: (s) => {
    const both = HOURS_MINUTES.exec(s);
    if (both) return Number(both[1]) + Number(both[2]) / 60;
    const minutes = MINUTES.exec(s);
    if (minutes) return num(minutes[1]!) / 60;
    const hours = HOURS.exec(s);
    return hours && num(hours[1]!);
  },
};
/** 2 chữ số lẻ, nửa làm tròn lên; cộng số rất nhỏ vì 0.215 lưu dạng nhị phân thành 0.21499… */
const round2 = (n: number) => Math.round(n * 100 + 1e-9) / 100;
const UNIT = { percent: '%', hours: 'h' };

/** Tính mục I Cả phòng từ chữ của các team: ô `stat` lấy trung bình cộng, ô khác ghép theo team. */
export function deptStats(type: ReportType, teams: readonly TeamNote[]): DeptStats {
  const out: DeptStats = { values: {}, missing: [] };
  for (const { key, section, label, long, stat } of REPORT_FIELDS[type].summary) {
    if (section !== 'I') continue;
    const notes = teams.map((t) => ({ name: t.name, text: (t.fields[key] ?? '').trim() }));
    if (stat) {
      const read = notes.map((n) => ({ name: n.name, value: READ[stat](n.text) }));
      const nums = read.flatMap((r) => r.value ?? []);
      const missing = read.filter((r) => r.value === null).map((r) => r.name);
      if (nums.length) out.values[key] = `${round2(nums.reduce((a, b) => a + b, 0) / nums.length)}${UNIT[stat]}`;
      if (missing.length) out.missing.push({ label, teams: missing });
    } else {
      const text = notes
        .filter((n) => n.text)
        .map((n) => `${n.name}:${long ? '\n' : ' '}${n.text}`)
        .join(long ? '\n' : '; ');
      if (text) out.values[key] = text;
    }
  }
  return out;
}
