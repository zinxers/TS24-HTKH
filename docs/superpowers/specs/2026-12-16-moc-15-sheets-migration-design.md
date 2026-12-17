# Mốc 15: chép dữ liệu Google Sheet sang TS24-HTKH (sheets-migration)

- Ngày: 2026-12-16 · Trạng thái: đã duyệt 2026-12-16 · đã làm 2026-12-16 (chưa chạy thật lên staging)
- Nguồn: ADR-0005 (bước 2 lộ trình), `.claude/rules/database.md` mục sheets-migration.

## 1. Mục đích

Đưa toàn bộ dữ liệu thật của hệ thống cũ HTKH-KPI (Google Sheet `HTKH-KPI-data`) sang DB staging của TS24-HTKH
để chuẩn bị chạy song song (ADR-0005 bước 3). Dữ liệu trên DB mới làm lại từ đầu: **xóa sạch, chép lại từ Sheet**.
Người dùng tự đăng nhập và thiết lập lại (Template TS24, phiên TS24) trên hệ thống mới.

Thành công: một lệnh chép xong, đối chiếu số dòng từng tab và tổng tiền KPI theo người × kỳ **lệch 0**;
người dùng đăng nhập bằng mật khẩu cũ và thấy đúng số liệu KPI, báo cáo WR/MR/QR như hệ thống cũ.

## 2. Mục tiêu, không làm, không được xảy ra

Mục tiêu:
- Công cụ dòng lệnh `tools/sheets-migration` đọc file `.xlsx` tải từ Sheet và ghi vào PostgreSQL.
- Chạy lại bao nhiêu lần cũng được: mỗi lần là một lần làm mới toàn bộ.
- `--dry-run`: đọc, kiểm, in báo cáo, không ghi.

Không làm:
- Không chép lịch làm việc (`LICH_LAM_VIEC`): hệ thống mới tự tạo lịch riêng (người dùng quyết 2026-12-16).
- Không chép Template TS24, phiên TS24, phiên đăng nhập (hệ thống cũ cất trong Script Properties, không có trên Sheet).
- Không gọi Google API, không tạo tài khoản dịch vụ.
- Không đồng bộ từng dòng (thêm/sửa/xóa lẻ); không ghi production.

Không được xảy ra:
- Ghi vào Google Sheet hay repo cũ (công cụ chỉ đọc file trên máy nên không thể).
- DB ở trạng thái dở dang: lỗi ở bất kỳ bước nào thì rollback toàn bộ, DB giữ nguyên như trước khi chạy.
- In email, họ tên, mật khẩu, nội dung hỗ trợ ra log hay báo cáo. Báo cáo chỉ in số đếm, tên tab, số dòng Sheet, lý do lỗi.
- Báo "đạt" khi đối chiếu lệch.

## 3. Ràng buộc

- Sheet chỉ đọc; người dùng tải file thủ công (Tệp → Tải xuống → .xlsx). File hiện có: `D:\Downloads\AI\PROJECTS\TS24-HTKH\HTKH-KPI-data.xlsx` (nằm ngoài repo, không commit).
- File chứa dữ liệu cá nhân và mật khẩu dạng chữ thường: không chép vào repo, test chỉ dùng fixture giả.
- Lớp: `tools/*` được import `core`, `db`, `shared` (`docs/architecture.md` mục 2); đọc xlsx thêm `xlsx-report` cho tools
  (xem mục 6, cần sửa `.dependency-cruiser.cjs` và ghi chú kiến trúc).
- `DATABASE_URL` hiện là role `ts24_app` (không có quyền `TRUNCATE`, không tắt được trigger). Công cụ dùng biến riêng
  `MIGRATION_DATABASE_URL` trỏ role chủ (`postgres`, cổng session/direct, không qua transaction pooler 6543),
  chỉ đặt trong `.env.local` của máy chạy, không đưa lên Vercel/GitHub.
- Ghi chỉ vào staging hoặc local. Công cụ từ chối chạy nếu host trong URL không nằm trong danh sách cho phép
  (`localhost`, `127.0.0.1`, project staging `uakaccibucgboyhbzyzt`).

## 4. Dữ liệu nguồn (đã kiểm file 2026-12-16)

| Tab | Số dòng | Ghi chú |
|---|---|---|
| `USER` | 21 | 1 Trưởng phòng (team trống), 3 Quản lý, 17 Nhân Viên; đều "Hoạt động" |
| `KPI` | 28.069 | sạch: ticket, kênh, phân loại, nội dung, Row ID đều hợp lệ; không Row ID trùng; mọi email có trong `USER`. Timestamp là chuỗi `dd/MM/yyyy H:mm:ss` (giờ VN) |
| `TICKET_TS24` | 15.229 | 15 cột (thời điểm tạo, email, Odoo ID, mã, tiêu đề, nội dung, team, kênh dòng 1/2, phân loại, trạng thái, thời điểm đóng, loại, số dòng nháp) |
| `NHAT_KY` | 31.898 | hầu hết "Tạo ticket TS24", "Đóng ticket TS24", "Gửi mail TS24"; vài thao tác tài khoản, ngày nghỉ |
| `BAO_CAO_TUAN` | 95 | phạm vi = tên team hoặc "Cả phòng"; mục = khóa trường báo cáo (`vanDe`, `mrQuyTrinh`…); chỉ bản mới nhất, không có kỳ |
| `NGAY_NGHI` | 1 | |
| `DON_GIA` | không có tab | đơn giá chưa từng đổi: dùng đơn giá mặc định |
| `LICH_LAM_VIEC` | 1 | không chép |

Số liệu trên là của file hiện tại; công cụ không giả định chúng, chỉ dùng để kiểm thử thủ công lần đầu.

## 5. Phương án đã cân nhắc

1. **Đọc file .xlsx tải về (đã chọn).** Không cần quyền Google, bảo đảm tuyệt đối chỉ đọc, không thêm secret Google. Đổi lại mỗi lần chạy phải tải file mới (khoảng 1 phút).
2. Gọi Google Sheets API bằng tài khoản dịch vụ mới, quyền xem. Tự động được, nhưng thêm secret, thư viện `googleapis`, thao tác Google Cloud.
3. Chạy SQL tay qua Supabase. Loại: không lặp lại được, không test, không đối chiếu tự động.

Người dùng chọn phương án 1 (2026-12-16). Mô hình ghi "xóa sạch rồi chép lại mỗi lần" thay cho đồng bộ từng dòng: người dùng quyết không giữ dữ liệu nào trên DB mới.

## 6. Thiết kế

### Lệnh

```
pnpm --filter @ts24-htkh/sheets-migration start <đường dẫn .xlsx> [--dry-run]
```

In báo cáo: số dòng đọc từng tab, số dòng sẽ ghi/đã ghi, dòng bị từ chối (tab, số dòng Sheet, lý do), bảng đối chiếu.
Mã thoát khác 0 khi có dòng bị từ chối, đối chiếu lệch, hoặc lỗi. Có dòng bị từ chối thì không ghi gì (kể cả khi không `--dry-run`): lệch 0 là điều kiện, không có "chép một phần".

### Đọc file

Mở rộng `packages/xlsx-report/src/read-sheet.ts`: thêm hàm đọc **sheet theo tên** (giữ `readFirstSheet` như cũ, dùng chung phần giải nén và giải mã ô).
Tab bắt buộc: `USER`, `KPI`. Tab khác thiếu thì coi như rỗng (giống hệ thống cũ: tab tạo khi có thao tác đầu tiên).
Kiểm dòng tiêu đề từng tab đúng như `HTKH-KPI/app/src/Config.js` (`USER_HEADERS`, `DATA_HEADERS`…); sai tiêu đề là lỗi, dừng.

### Chuyển đổi (logic thuần, có test)

Đặt ở `tools/sheets-migration/src/` (hàm thuần, không IO), mỗi tab một file:

| Tab → bảng | Quy tắc |
|---|---|
| `USER` → `app_user` | email chuẩn hóa chữ thường, bỏ khoảng trắng; vai trò `Trưởng phòng/Quản lý/Nhân Viên` → `head/manager/staff`; team theo tên → id team; trạng thái `Hoạt động/Khóa` → `active/locked`; mật khẩu băm argon2id bằng `password-hasher.ts` của `core` (hiện chưa xuất ở `packages/core/src/index.ts`: thêm export); `Đăng nhập sai` → `failed_login_count`. Đúng một `head` (DB có `ux_one_head`). Dòng mật khẩu trống: tài khoản không có mật khẩu (`password_hash` null), đặt sau bằng trang /accounts. |
| `KPI` → `kpi_report` | `created_at` = Timestamp hiểu theo `Asia/Ho_Chi_Minh`; `user_id` theo email; `full_name`, `team_id` lấy từ dòng KPI (họ tên, team lúc gửi), không lấy từ `USER`; `row_id` = Row ID; kiểm lại bằng `checkKpiRow` của `shared`. |
| (không có `DON_GIA`) → `kpi_rate` | chèn lại 11 đơn giá mặc định `2000-01-01` như migration `20261119012818`. Nếu sau này có tab `DON_GIA`: mỗi dòng × 11 kênh → `effective_from`, `amount`, `created_by` theo email người đổi. |
| `NGAY_NGHI` → `holiday` | ngày, tên; `created_by` theo email người thêm; `created_at` = Thời điểm. |
| `BAO_CAO_TUAN` → `report_note` | loại báo cáo suy từ khóa trường theo định nghĩa trong `packages/shared/src/report.ts` (WR/MR/QR); `team_id` theo phạm vi ("Cả phòng" → null); `period_start` = kỳ mà màn hình Báo cáo mở mặc định lúc chạy công cụ (`reportPeriods(type, today)[1]`, kỳ vừa xong đang viết báo cáo) của loại báo cáo đó (tuần/tháng/quý TS24, tính bằng `shared`), để báo cáo hiện ra như hệ thống cũ (bản cũ không lưu kỳ, luôn hiện bản mới nhất; người dùng quyết 2026-12-16); các trường cùng (loại, kỳ, team) gom vào một `fields` jsonb; `updated_by`, `updated_by_name` theo người sửa; `updated_at` = thời điểm sửa mới nhất. |
| `TICKET_TS24` → `ts24_ticket` | `user_id` theo email; `odoo_id`, `name` (mã ticket), `title`, `noi_dung`, `created_at`, `closed_at`; `status`: `Đã tạo` → `created`, `Đã đóng` → `closed`; `kind`: `Email` → `email`, `Ticket` hoặc trống (dòng 13 cột đời đầu) → `image` (bản cũ không phân biệt ảnh/Excel); `kenh`: kênh dòng 1 bắt đầu bằng `PI` → `PI`, còn lại (gồm dòng Email, kênh trống) → `C` như `Ts24.js` của bản cũ. Giá trị khác các giá trị trên là dòng bị từ chối. `mst` không có cột riêng: lấy từ tiêu đề theo đúng cách hệ thống cũ dựng tiêu đề, không lấy được thì `''`. `draft` = null (ticket cũ không có dòng nháp đầy đủ). |
| `NHAT_KY` → `audit_log` | `actor_id` theo email người thực hiện; `created_at` = Thời điểm; thao tác có tương đương thì dùng mã mới (`account.create`, `account.delete`, `holiday.add`, `ts24.mail_send`…), thao tác không có tương đương (`Tạo ticket TS24`, `Đóng ticket TS24`, `Tự đổi mật khẩu`…) ghi `action = 'legacy'`, `detail = {thaoTac, taiKhoan, chiTiet}` nguyên văn; `target_id` khi cột Tài khoản là email có trong `USER`. |

Email trong các tab không có trong `USER` (người đã bị xóa): **không tạo tài khoản giữ chỗ** (người dùng quyết định 2026-12-17, thay quy tắc cũ). Cột Tài khoản của `NHAT_KY` không có trong `USER`: `target_id` null, `detail.taiKhoan` vẫn giữ email cũ. `DON_GIA`: người đổi không có trong `USER` thì `created_by` null. Mọi trường hợp khác (`KPI`, `TICKET_TS24`, người thực hiện của `NHAT_KY`, người sửa của `BAO_CAO_TUAN`, người thêm của `NGAY_NGHI`) là dòng bị từ chối, nêu số dòng Sheet và lý do, không nêu email.

### Ghi (một transaction, role chủ)

1. `BEGIN`.
2. `TRUNCATE` mọi bảng dữ liệu trong `public` trừ `team` (dữ liệu tham chiếu do migration tạo, tên trùng Sheet): `app_user`, `user_session`, `audit_log`, `kpi_report`, `kpi_rate`, `report_note`, `work_schedule`, `holiday`, `ts24_session`, `ts24_template`, `ts24_ticket` (`RESTART IDENTITY CASCADE`). Danh sách lấy từ catalog (`pg_tables` schema `public` trừ `team`), để bảng thêm sau này không bị sót; bảng lạ chưa có quy tắc thì dừng và báo.
3. Tắt riêng trigger `kpi_rate_guard` bằng `ALTER TABLE public.kpi_rate DISABLE TRIGGER kpi_rate_guard`, chèn đơn giá, rồi `ENABLE` lại ngay trong transaction (DDL trong transaction nên rollback cũng trả trigger về bật). Không dùng `session_replication_role = replica`: nó tắt cả trigger khóa ngoại và `app_user_exactly_one_head`.
4. Chèn theo thứ tự khóa ngoại: `app_user` → `kpi_rate`, `holiday`, `report_note`, `kpi_report`, `ts24_ticket`, `audit_log`. Chèn theo lô (tham số `$n`, không ghép chuỗi giá trị).
5. Đối chiếu (mục dưới) bằng câu đọc trên DB trong cùng transaction.
6. Lệch 0: `COMMIT`. Lệch: `ROLLBACK`, in bảng lệch.

Không đi qua Service/Policy của `core` (không có người dùng thao tác, không ghi `audit_log` cho lần chép); chỉ dùng hàm thuần và hàm băm mật khẩu.

### Đối chiếu

- Số dòng từng tab Sheet = số dòng bảng đích với `USER`, `KPI`, `NGAY_NGHI`, `TICKET_TS24`, `NHAT_KY`. `BAO_CAO_TUAN`: số trường (cặp phạm vi × mục) trong Sheet = tổng số khóa trong `fields` của `report_note`. `kpi_rate` = 11 dòng mặc định `2000-01-01` + số dòng `DON_GIA` × 11 (dòng `DON_GIA` ngày `2000-01-01` thay dòng mặc định cùng kênh, không cộng thêm).
- Tổng tiền KPI theo người × kỳ: tính từ Sheet bằng hàm kỳ của `shared` (`period`) và đơn giá mặc định; so với DB qua view `kpi_report_priced` gom theo `user_id` × kỳ. Kỳ = tháng TS24 (16 → 15) và tuần TS24 (thứ Sáu → thứ Năm).
- Số tài khoản theo vai trò và trạng thái.
In bảng: mục, Sheet, DB, lệch. Mọi dòng lệch 0 mới đạt.

## 7. Kiểm thử

- Hàm thuần chuyển đổi từng tab: test đơn vị với fixture giả (không dùng dữ liệu thật), gồm dòng hợp lệ, dòng lỗi từng loại, timestamp `H:mm:ss` một và hai chữ số giờ, mốc giờ gần nửa đêm (đúng kỳ), email hoa/thường.
- Đọc xlsx theo tên tab: test với file xlsx nhỏ tạo trong test.
- Ghi + đối chiếu: test DB (`test:db`, cần `supabase start`) chạy toàn bộ trên DB local với fixture giả: chạy hai lần liên tiếp cho cùng kết quả; dữ liệu cũ bị xóa; lỗi giữa chừng thì DB giữ nguyên; trigger `kpi_rate` còn bật sau khi chạy.
- Chặn host: URL không thuộc danh sách cho phép thì từ chối trước khi kết nối.

## 8. Vận hành

Runbook mới `docs/runbooks/chep-du-lieu-sheet.md`: tải file, đặt `MIGRATION_DATABASE_URL`, chạy `--dry-run`, chạy thật, kiểm đăng nhập và số liệu.
Chạy thật lên staging là thao tác xóa dữ liệu không hoàn tác: chỉ chạy khi người dùng yêu cầu ở bước đó. Sau khi chạy: mọi phiên đăng nhập mất, lịch làm việc trên staging mất (người dùng đã đồng ý); xóa sạch bucket `avatars` (ảnh gắn `userId` cũ thành mồ côi, là dữ liệu cá nhân).
Cập nhật `docs/architecture.md` (bỏ nhãn "chưa dựng" của `sheets-migration`, ghi tools được import `xlsx-report`) và `.dependency-cruiser.cjs` cùng PR; đổi quy tắc phụ thuộc nên viết ADR ngắn.

## 9. Để builder quyết

Cấu trúc file trong `tools/sheets-migration/src/`, cách tách luật đổi thao tác `NHAT_KY` (lấy đủ chuỗi thao tác từ code bản cũ), kích thước lô chèn, cách in bảng báo cáo, cách tắt trigger `kpi_rate` trong transaction (mục 6 bước 3).

## 10. Quyết định của Claude (người dùng kiểm khi đọc)

- Giữ bảng `team` (dữ liệu tham chiếu của migration, tên trùng Sheet) thay vì xóa và tạo lại.
- Mật khẩu: băm từ Sheet, người dùng đăng nhập bằng mật khẩu cũ (như lần chép user 2026-12-02).
- `audit_log`: thao tác không có tương đương ghi `legacy` kèm nguyên văn.
- Có dòng bị từ chối thì không ghi gì.
- Dùng biến `MIGRATION_DATABASE_URL` (role chủ) riêng, có danh sách host cho phép.
- `TICKET_TS24`: `Ticket`/trống → `image`, Email → kênh `C`.
- Không có tài khoản giữ chỗ (quyết định 2026-12-17): email lạ thì từ chối dòng, riêng tài khoản đích nhật ký và người đổi đơn giá thì để null.
- Ảnh đại diện trong bucket `avatars`: công cụ không đụng (không qua transaction được); runbook có bước xóa sạch bucket trên Supabase sau khi chép thật, vì `userId` cũ không còn.
