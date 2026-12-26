-- Mã nhân viên (Mã NV) để ghi vào bảng đánh giá hằng tháng. Kiểu chữ để giữ số 0 đầu; Trưởng phòng nhập tay.
alter table public.app_user add column employee_code text
  constraint app_user_employee_code_check check (employee_code ~ '^[0-9A-Za-z-]{1,20}$');
create unique index ux_app_user_employee_code on public.app_user (employee_code) where deleted_at is null;
