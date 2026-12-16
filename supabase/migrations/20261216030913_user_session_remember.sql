-- Ghi nhớ đăng nhập (ADR-0014). Dòng cũ = false: hành vi như ADR-0008.
alter table public.user_session add column remember boolean not null default false;
