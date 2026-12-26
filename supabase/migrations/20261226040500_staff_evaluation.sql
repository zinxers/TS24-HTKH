-- Đánh giá nhân viên hằng tháng. staff_evaluation: bản đang làm, mỗi người mỗi tháng một dòng (team_id null = dòng
-- Trưởng phòng). evaluation_month: mỗi tháng một dòng, giữ việc gửi của từng team và ảnh chụp bản đã duyệt; dòng này
-- cũng là khóa để các thao tác ghi cùng tháng chạy lần lượt. Không xóa dòng ở cả hai bảng.
create table public.staff_evaluation (
  id uuid primary key default gen_random_uuid(),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  user_id uuid not null references public.app_user (id) on delete restrict,
  team_id uuid references public.team (id) on delete restrict,
  csat numeric(3,1) check (csat between 0 and 20),
  qa numeric(3,1) check (qa between 0 and 20),
  sla numeric(3,1) check (sla between 0 and 15),
  solved numeric(3,1) check (solved between 0 and 10),
  reopen numeric(3,1) check (reopen between 0 and 10),
  tagging numeric(3,1) check (tagging between 0 and 10),
  notes numeric(3,1) check (notes between 0 and 10),
  discipline numeric(3,1) check (discipline between 0 and 5),
  surplus boolean not null default false,
  excluded boolean not null default false,
  work text not null default '' check (char_length(work) <= 5000),
  version integer not null default 1,
  updated_by uuid not null references public.app_user (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (month, user_id)
);
create index ix_staff_evaluation_user_month on public.staff_evaluation (user_id, month desc);

create table public.evaluation_month (
  month text primary key check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  submissions jsonb not null default '{}'::jsonb,
  approved jsonb,
  approved_by uuid references public.app_user (id) on delete restrict,
  approved_at timestamptz,
  version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger staff_evaluation_set_updated_at
  before update on public.staff_evaluation
  for each row execute function public.set_updated_at();
create trigger evaluation_month_set_updated_at
  before update on public.evaluation_month
  for each row execute function public.set_updated_at();

grant select, insert, update on public.staff_evaluation, public.evaluation_month to ts24_app;
alter table public.staff_evaluation enable row level security;
alter table public.evaluation_month enable row level security;
create policy staff_evaluation_select_ts24_app on public.staff_evaluation for select to ts24_app using (true);
create policy staff_evaluation_insert_ts24_app on public.staff_evaluation for insert to ts24_app with check (true);
create policy staff_evaluation_update_ts24_app on public.staff_evaluation for update to ts24_app using (true) with check (true);
create policy evaluation_month_select_ts24_app on public.evaluation_month for select to ts24_app using (true);
create policy evaluation_month_insert_ts24_app on public.evaluation_month for insert to ts24_app with check (true);
create policy evaluation_month_update_ts24_app on public.evaluation_month for update to ts24_app using (true) with check (true);
revoke all on public.staff_evaluation, public.evaluation_month from anon, authenticated;
