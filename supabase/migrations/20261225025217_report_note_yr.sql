-- Báo cáo năm (YR): report_note nhận thêm loại 'YR'. Chỉ nới ràng buộc, tương thích với code đang chạy.
alter table public.report_note
  drop constraint report_note_report_type_check,
  add constraint report_note_report_type_check check (report_type in ('WR', 'MR', 'QR', 'YR'));
