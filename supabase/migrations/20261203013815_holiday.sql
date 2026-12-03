-- Mốc 10b: ngày lễ, mỗi dòng một ngày; một đợt nhiều ngày ghi thành nhiều dòng cùng tên.
-- Bỏ ngày lễ là xóa mềm (deleted_at, deleted_by). Lịch làm việc đọc bảng này mỗi lần dựng, kiểm, xem, xuất.
create table public.holiday (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  name text not null check (char_length(name) between 1 and 100),
  created_by uuid not null references public.app_user (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references public.app_user (id) on delete restrict
);
create unique index ux_holiday_day on public.holiday (day) where deleted_at is null;
create trigger holiday_set_updated_at
  before update on public.holiday
  for each row execute function public.set_updated_at();

grant select, insert, update on public.holiday to ts24_app;
alter table public.holiday enable row level security;
create policy holiday_select_ts24_app on public.holiday for select to ts24_app using (true);
create policy holiday_insert_ts24_app on public.holiday for insert to ts24_app with check (true);
create policy holiday_update_ts24_app on public.holiday for update to ts24_app using (true) with check (true);
revoke all on public.holiday from anon, authenticated;
