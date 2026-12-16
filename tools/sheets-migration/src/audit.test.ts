import { describe, expect, it } from 'vitest';
import { mapAudit } from './audit';
import { HEADERS } from './model';

const H = [...HEADERS.LOG];
const ts = '16/12/2026 8:00:00';

describe('mapAudit', () => {
  it('đổi thao tác và chuẩn hóa email', () => {
    const { audit, rejects } = mapAudit([H, [ts, ' Boss@Example.com ', 'Xóa tài khoản', ' X@Example.com', 'chi tiết'], [ts, 'boss@example.com', 'Tạo ticket TS24', 'TICKET/9', 'nd']]);
    expect(rejects).toEqual([]);
    expect(audit[0]).toMatchObject({ actorEmail: 'boss@example.com', action: 'account.delete', targetEmail: 'x@example.com', detail: { thaoTac: 'Xóa tài khoản', chiTiet: 'chi tiết' } });
    expect(audit[1]).toMatchObject({ action: 'legacy', targetEmail: null, detail: { thaoTac: 'Tạo ticket TS24' } });
  });
  it('bảng đổi đủ', () => {
    const names = ['Thêm tài khoản', 'Sửa tài khoản', 'Đặt mật khẩu', 'Tự sửa họ tên', 'Thêm ngày nghỉ', 'Xóa ngày nghỉ', 'Gửi mail TS24', 'Gửi mail TS24 — không rõ kết quả'];
    const { audit } = mapAudit([H, ...names.map((n) => [ts, 'a@example.com', n, '', ''])]);
    expect(audit.map((a) => a.action)).toEqual(['account.create', 'account.update', 'account.set_password', 'profile.update', 'holiday.add', 'holiday.remove', 'ts24.mail_send', 'legacy']);
  });
  it('reject thiếu người thực hiện hoặc giờ hỏng', () => {
    const { audit, rejects } = mapAudit([H, [ts, '', 'Thêm tài khoản', '', ''], ['hỏng', 'a@example.com', 'Thêm tài khoản', '', '']]);
    expect(audit).toEqual([]);
    expect(rejects.map((r) => r.row)).toEqual([2, 3]);
  });
});
