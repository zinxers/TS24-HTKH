-- Mật khẩu do người khác đặt phải đổi ở lần đăng nhập đầu (ADR-0019). Tài khoản đang có = false: không bị bắt đổi.
alter table public.app_user add column must_change_password boolean not null default false;
