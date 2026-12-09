-- Mốc 12a: lưu nội dung và dòng nháp (kênh, phân loại) của ticket để dựng lại danh sách "ticket của tôi".
alter table public.ts24_ticket
  add column noi_dung text not null default '',
  add column draft jsonb;
