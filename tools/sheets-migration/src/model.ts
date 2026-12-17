import type { IsoDate, Kenh, PhanLoai, ReportType, Role } from '@ts24-htkh/shared';
import { KENH } from '@ts24-htkh/shared';

export type { Role };

export const TAB = {
  USER: 'USER',
  KPI: 'KPI',
  RATES: 'DON_GIA',
  LOG: 'NHAT_KY',
  HOLIDAYS: 'NGAY_NGHI',
  WEEKLY: 'BAO_CAO_TUAN',
  TS24: 'TICKET_TS24',
} as const;

// Chép nguyên văn từ HTKH-KPI/app/src/Config.js (USER_HEADERS, DATA_HEADERS, RATE_HEADERS...).
export const HEADERS: Record<keyof typeof TAB, readonly string[]> = {
  USER: ['Email', 'Chức vụ', 'Họ và tên', 'Team', 'Mật khẩu', 'Trạng thái', 'Đăng nhập sai'],
  KPI: ['Timestamp', 'ID (mail)', 'Họ và Tên', 'Ticket Number', 'Team', 'Kênh - Tình trạng', 'Phân loại Ticket', 'Nội dung hỗ trợ', 'Row ID'],
  RATES: ['Áp dụng từ ngày', ...KENH, 'Người đổi', 'Thời điểm đổi'],
  LOG: ['Thời điểm', 'Người thực hiện', 'Thao tác', 'Tài khoản', 'Chi tiết'],
  HOLIDAYS: ['Ngày', 'Tên ngày nghỉ', 'Người thêm', 'Thời điểm'],
  WEEKLY: ['Phạm vi', 'Mục', 'Nội dung', 'Người sửa', 'Thời điểm'],
  TS24: ['Thời điểm tạo', 'ID (mail)', 'Họ và tên', 'Odoo ID', 'Mã TICKET', 'Tiêu đề', 'Nội dung', 'Team', 'Kênh dòng 1', 'Kênh dòng 2', 'Phân loại', 'Trạng thái', 'Thời điểm đóng', 'Loại', 'Số dòng nháp'],
};

/** row = số dòng trên Sheet (1-based). */
export interface Reject { tab: string; row: number; reason: string }

export interface UserIn { email: string; fullName: string; role: Role; teamName: string | null; status: 'active' | 'locked'; password: string | null; failedLoginCount: number }
export interface KpiIn { row: number; rowId: string; email: string; fullName: string; teamName: string | null; ticket: string; kenh: Kenh; phanLoai: PhanLoai; noiDung: string; createdAt: string }
export interface RateIn { row: number; effectiveFrom: IsoDate; kenh: Kenh; amount: number; byEmail: string | null }
export interface HolidayIn { row: number; day: IsoDate; name: string; byEmail: string; createdAt: string }
export interface NoteIn { reportType: ReportType; periodStart: IsoDate; teamName: string | null; fields: Record<string, string>; byEmail: string; byName: string; byRow: number; updatedAt: string; sheetFieldCount: number }
export interface TicketIn { row: number; email: string; odooId: number; name: string; mst: string; kenh: 'C' | 'PI'; title: string; noiDung: string; kind: 'image' | 'email'; status: 'created' | 'closed'; createdAt: string; closedAt: string | null }
export interface AuditIn { row: number; actorEmail: string; action: string; targetEmail: string | null; detail: Record<string, unknown>; createdAt: string }
export interface Model {
  users: UserIn[]; kpi: KpiIn[]; rates: RateIn[]; holidays: HolidayIn[]; notes: NoteIn[]; tickets: TicketIn[]; audit: AuditIn[];
  rejects: Reject[]; sheetRows: Record<string, number>;
}
