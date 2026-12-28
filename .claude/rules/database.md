---
paths:
  - "packages/db/**"
  - "supabase/**"
---

# Database (PostgreSQL / Supabase)

## Migration
- Mỗi thay đổi schema là file mới: `supabase migration new <ten_ngan>`. **Không sửa migration đã chạy trên production.**
- Migration đi chung PR với code dùng nó; sau đó `pnpm --filter @ts24-htkh/db gen:types` và commit `types.generated.ts`.
- Thay đổi có thể làm gãy app: expand → contract qua 2 lần deploy.
- Không chạy migration hay ghi dữ liệu trên production khi người dùng chưa yêu cầu.

## Schema
- Bảng mới có `id uuid`, `created_at`, `updated_at`; bảng cho phép xóa có `deleted_at`, `deleted_by`. Ngoại lệ đang có: `work_schedule`, `evaluation_month` (khóa `month`), `ts24_session` (khóa `user_id`, không có `updated_at`), `ts24_template` (khóa `user_id, kind`, không có `created_at`), `ts24_ticket` (`id bigint`, không có `updated_at`), `report_note` (không có `created_at`).
- Unique trên bảng có soft delete là partial index `where deleted_at is null`. Khóa ngoại của bảng mới dùng `on delete restrict`. Ngoại lệ đang có: `user_id` của `ts24_session`, `ts24_template`, `ts24_ticket` dùng `on delete cascade`; khóa ngoại của `report_note` và `work_schedule` không khai báo `on delete`.
- Quy tắc nghiệp vụ quan trọng đặt cả ở DB: `ux_one_head` (đúng một Trưởng phòng), trigger chặn đổi email.
- RLS bật cho **mọi** bảng trong `public` (mặc định chặn hết); `pnpm check:rls` phải sạch.

## Soft delete
- Mặc định soft delete. Hard delete chỉ qua job dọn dẹp đã duyệt, cho bảng phụ. Ngoại lệ: `user_session` và `ts24_session` là dữ liệu phiên, được xóa hẳn lúc chạy.
- `kpi_report`: soft delete, bắt buộc `delete_reason`.
- `audit_log`: chỉ thêm; revoke `update`, `delete`.
- `work_schedule`: không xóa, giữ bản nháp và bản công bố theo version.
- `staff_evaluation`, `evaluation_month`: không xóa, `ts24_app` không có quyền `delete`. Người không cần đánh giá thì đánh dấu `excluded`.
- Yêu cầu xóa dữ liệu cá nhân: ẩn danh hóa, hỏi phòng pháp lý trước.

## Repository (`packages/db/src/repositories/`)
- Mọi câu đọc bảng có soft delete lọc `deleted_at is null`. `BaseRepository` có sẵn `findById`, `softDelete(id, actorId)`; hiện chỉ `UserRepository` kế thừa, repository khác tự lọc hoặc đọc view `kpi_report_priced` (đã lọc sẵn).
- Chỉ đọc/ghi một bảng (hoặc bảng phụ gắn chặt); không chứa luật nghiệp vụ.
- Câu SQL dùng tham số (`$1`), không ghép chuỗi giá trị từ input.
