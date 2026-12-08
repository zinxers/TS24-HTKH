-- Mốc 11b: vết ticket TS24 tạo từ web (ảnh). Chỉ đóng được ticket có ở đây của chính mình.
create table public.ts24_ticket (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.app_user (id) on delete cascade,
  odoo_id integer not null unique,
  name text not null default '',
  mst text not null,
  kenh text not null check (kenh in ('C', 'PI')),
  title text not null,
  kind text not null default 'image' check (kind in ('image', 'excel', 'email')),
  status text not null default 'created' check (status in ('created', 'closed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index ts24_ticket_user_created_idx on public.ts24_ticket (user_id, created_at desc);

grant select, insert, update on public.ts24_ticket to ts24_app;
alter table public.ts24_ticket enable row level security;
create policy ts24_ticket_select_ts24_app on public.ts24_ticket for select to ts24_app using (true);
create policy ts24_ticket_insert_ts24_app on public.ts24_ticket for insert to ts24_app with check (true);
create policy ts24_ticket_update_ts24_app on public.ts24_ticket for update to ts24_app using (true) with check (true);
revoke all on public.ts24_ticket from anon, authenticated;
