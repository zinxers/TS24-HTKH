-- Mốc 10a: lịch làm việc tháng, mỗi tháng một dòng. draft là bản nháp Trưởng phòng sửa,
-- published là bản đã công bố. version tăng 1 mỗi lần ghi, dùng để chặn ghi đè (khóa lạc quan).
-- Không xóa (xem .claude/rules/database.md).
create table public.work_schedule (
  month text primary key check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  draft jsonb not null,
  published jsonb,
  version integer not null default 1,
  created_by uuid not null references public.app_user (id),
  created_at timestamptz not null default now(),
  updated_by uuid not null references public.app_user (id),
  updated_at timestamptz not null default now(),
  published_by uuid references public.app_user (id),
  published_at timestamptz
);

grant select, insert, update on public.work_schedule to ts24_app;
alter table public.work_schedule enable row level security;
create policy work_schedule_select_ts24_app on public.work_schedule for select to ts24_app using (true);
create policy work_schedule_insert_ts24_app on public.work_schedule for insert to ts24_app with check (true);
create policy work_schedule_update_ts24_app on public.work_schedule for update to ts24_app using (true) with check (true);
revoke all on public.work_schedule from anon, authenticated;
