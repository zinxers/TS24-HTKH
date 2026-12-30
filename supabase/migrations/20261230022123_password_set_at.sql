-- Mật khẩu do người khác đặt có hạn (ADR-0021). Trống = chủ tài khoản tự đặt, hoặc chưa ghi nhận: không tính hạn.
alter table public.app_user add column password_set_at timestamptz;
update public.app_user set password_set_at = now() where must_change_password;
