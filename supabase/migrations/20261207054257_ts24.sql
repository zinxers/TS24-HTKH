-- Mốc 11a: kết nối TS24 (Odoo). Mỗi người một phiên (session_id mã hóa AES-GCM, chỉ server đọc)
-- và tối đa một Template cho mỗi loại (ticket, email). Xóa người dùng thì mất cả hai.
create table public.ts24_session (
  user_id uuid primary key references public.app_user (id) on delete cascade,
  session_id_enc text not null,
  odoo_uid integer not null,
  odoo_login text not null,
  odoo_name text not null,
  created_at timestamptz not null default now(),
  checked_at timestamptz not null default now()
);

grant select, insert, update, delete on public.ts24_session to ts24_app;
alter table public.ts24_session enable row level security;
create policy ts24_session_select_ts24_app on public.ts24_session for select to ts24_app using (true);
create policy ts24_session_insert_ts24_app on public.ts24_session for insert to ts24_app with check (true);
create policy ts24_session_update_ts24_app on public.ts24_session for update to ts24_app using (true) with check (true);
create policy ts24_session_delete_ts24_app on public.ts24_session for delete to ts24_app using (true);
revoke all on public.ts24_session from anon, authenticated;

create table public.ts24_template (
  user_id uuid not null references public.app_user (id) on delete cascade,
  kind text not null check (kind in ('ticket', 'email')),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);
create trigger ts24_template_set_updated_at
  before update on public.ts24_template
  for each row execute function public.set_updated_at();

grant select, insert, update on public.ts24_template to ts24_app;
alter table public.ts24_template enable row level security;
create policy ts24_template_select_ts24_app on public.ts24_template for select to ts24_app using (true);
create policy ts24_template_insert_ts24_app on public.ts24_template for insert to ts24_app with check (true);
create policy ts24_template_update_ts24_app on public.ts24_template for update to ts24_app using (true) with check (true);
revoke all on public.ts24_template from anon, authenticated;
