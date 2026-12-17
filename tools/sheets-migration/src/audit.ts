import { checkHeader, dataRows, normEmail, parseVnTimestamp, unquote } from './cells';
import { HEADERS, type AuditIn, type Reject } from './model';

// Chuỗi thao tác bản cũ: Accounts.js, Holidays.js, Ts24.js. Khác bảng này → 'legacy'.
const ACTIONS: Record<string, string> = {
  'Thêm tài khoản': 'account.create',
  'Sửa tài khoản': 'account.update',
  'Đặt mật khẩu': 'account.set_password',
  'Xóa tài khoản': 'account.delete',
  'Tự sửa họ tên': 'profile.update',
  'Thêm ngày nghỉ': 'holiday.add',
  'Xóa ngày nghỉ': 'holiday.remove',
  'Gửi mail TS24': 'ts24.mail_send',
};

export function mapAudit(matrix: string[][] | undefined): { audit: AuditIn[]; rejects: Reject[] } {
  const audit: AuditIn[] = [];
  const rejects: Reject[] = [];
  if (!matrix || matrix.length === 0) return { audit, rejects };
  checkHeader('NHAT_KY', matrix[0] ?? [], HEADERS.LOG);
  for (const { row, cells } of dataRows(matrix)) {
    const c = (i: number) => unquote((cells[i] ?? '').trim());
    const actorEmail = normEmail(c(1));
    const createdAt = parseVnTimestamp(c(0));
    if (!actorEmail || !createdAt) { rejects.push({ tab: 'NHAT_KY', row, reason: !actorEmail ? 'Người thực hiện trống' : 'Thời điểm không đọc được' }); continue; }
    const thaoTac = c(2);
    audit.push({
      row, actorEmail, action: Object.hasOwn(ACTIONS, thaoTac) ? ACTIONS[thaoTac]! : 'legacy',
      targetEmail: c(3).includes('@') ? normEmail(c(3)) : null,
      detail: { thaoTac, taiKhoan: c(3), chiTiet: c(4) }, createdAt,
    });
  }
  return { audit, rejects };
}
