import { type EvaluationRow, type EvaluationStatus, type EvaluationTeam, type Role, toVnDate, type YearMonth } from '@ts24-htkh/shared';

/** Chức vụ như trên mẫu Excel, khác nhãn vai trò chung của app. */
export const EV_ROLE: Record<Role, string> = { head: 'Trưởng phòng', manager: 'Phó Trưởng phòng', staff: 'Nhân viên' };
export const EV_STATUS: Record<EvaluationStatus, string> = {
  scoring: 'Đang chấm',
  ready: 'Đã gửi đủ, chờ duyệt',
  approved: 'Đã duyệt',
  changed: 'Đã duyệt, có thay đổi chưa duyệt lại',
};

/** Điểm hiện một chữ số lẻ, dấu phẩy. */
export const fmtScore = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

/** "2026-12" → "12/2026". */
export const monthText = (m: YearMonth) => m.split('-').reverse().join('/');

/** Team có người, kèm số thứ tự như dòng "NHÓM n" của file Excel. */
export const shownTeams = (teams: EvaluationTeam[]) =>
  teams.map((team, i) => ({ team, label: `Nhóm ${i + 1}` })).filter(({ team }) => team.rows.length > 0);

const vnDate = (iso: string) => toVnDate(new Date(iso)).split('-').reverse();
export const dayMonth = (iso: string) => vnDate(iso).slice(0, 2).join('/');
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
export const dateTime = (iso: string) => `${vnDate(iso).join('/')} ${TIME.format(new Date(iso))}`;

export const personNote = (r: EvaluationRow) =>
  `${EV_ROLE[r.role]} · ${r.employeeCode ?? 'chưa có Mã NV'}`;
