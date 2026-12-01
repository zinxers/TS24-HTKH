-- Mốc 7b: khóa ảnh đại diện hiện tại; null = chưa có ảnh.
alter table public.app_user add column avatar_key uuid;
