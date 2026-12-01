# Mốc 7b: ảnh đại diện (avatar)

Trạng thái: người dùng đã duyệt ngày 2026-12-01.

## 1. Mục đích

Người dùng tự đặt ảnh đại diện của mình thay cho hai chữ cái đầu. Đồng nghiệp cũng thấy ảnh đó.

Người dùng đã quyết định:
- Đồng nghiệp thấy ảnh của nhau.
- Lưu bằng Supabase Storage (phương án A).

Các điểm còn lại là đề xuất, duyệt cùng spec này. Điểm đụng tới bảo mật và dữ liệu cá nhân gom ở mục 9.

## 2. Phạm vi

Làm:
- Tải lên, thay, gỡ ảnh của chính mình.
- Hiện ảnh ở thanh bên, menu người dùng, `/accounts`, bảng và khung chi tiết thành viên ở `/team`.
- Không có ảnh, hoặc ảnh tải lỗi: hiện hai chữ cái đầu như hiện nay.
- Dựng `packages/storage` (`FileStorage`, `SupabaseFileStorage`).

Không làm:
- Đặt hay gỡ ảnh thay người khác (kể cả Trưởng phòng).
- Công cụ kéo, phóng để chọn vùng cắt: tự cắt vuông ở giữa.
- Màn hình danh bạ. Nhân Viên hiện không có màn hình nào hiện tên đồng nghiệp, nên ở mốc này chỉ Quản lý và Trưởng phòng thấy ảnh người khác trên giao diện.
- Ảnh trong báo cáo, `/kpi`, file xlsx.

Không được xảy ra: URL ảnh công khai, khóa Supabase lộ ra client, thiếu cấu hình Storage làm hỏng đăng nhập hay chức năng khác.

## 3. Phương án lưu đã xem xét

| Phương án | Đánh đổi | Kết quả |
|---|---|---|
| A. Supabase Storage, bucket private | Đúng ADR-0002, dùng lại cho file khác; thêm khóa toàn quyền trên server, file và DB không cùng transaction | **Người dùng chọn** |
| B. `bytea` trong PostgreSQL | Không thêm secret, một transaction; trái ADR-0002 | Không chọn |
| C. Bucket public | Đơn giản nhất; kiến trúc cấm | Loại |

## 4. Dữ liệu

- Migration mới: `app_user.avatar_key uuid null`. Không đổi RLS, grant, trigger. `null` = không có ảnh.
- File: bucket `avatars` (private), đường dẫn `<userId>/<avatarKey>.jpg`. Mỗi lần tải lên sinh khóa mới nên không bao giờ ghi đè file.
- Bucket local khai báo ở `supabase/config.toml` (private, tối đa 100 KB, `image/jpeg`). Không tạo bucket bằng migration: CI chạy `supabase db start` chỉ có Postgres, không chắc có bảng của Storage.
- Bucket staging: người dùng tạo tay theo runbook, cùng giới hạn, không thêm policy nào trên `storage.objects` (mặc định chặn `anon`, `authenticated`).

## 5. Luồng

**Ảnh gửi lên.** Trình duyệt đọc file ảnh (chọn tối đa 10 MB), cắt vuông giữa, thu còn 256×256, xuất JPEG. Chọn JPEG vì `canvas.toBlob` xuất được trên mọi trình duyệt; WebP thì Safari không. Vẽ lại qua canvas cũng bỏ EXIF (vị trí chụp). File không phải ảnh đọc được: báo lỗi tiếng Việt, không gửi.

**API**

| Route | Việc | Trả về |
|---|---|---|
| `PUT /api/v1/me/avatar` | Body nhị phân `image/jpeg` | `{ user }` với `avatarKey` mới |
| `DELETE /api/v1/me/avatar` | Gỡ ảnh; chưa có ảnh thì không làm gì | `{ user }` |
| `GET /api/v1/users/[id]/avatar?v=<avatarKey>` | Trả ảnh | `image/jpeg`, `Cache-Control: private, max-age=3600`, `X-Content-Type-Options: nosniff` |

- Cả ba gọi `requireUser()`. `[id]` không phải uuid: 400. Không có ảnh, tài khoản đã xóa, file mất: 404.
- `v` chỉ để đổi URL khi ảnh đổi; server luôn trả ảnh hiện tại.
- Server kiểm khi tải lên: `Content-Type` đúng `image/jpeg`, kích thước 1 byte đến 100 KB (dừng đọc khi vượt, không tin `Content-Length`), ba byte đầu `FF D8 FF`. Sai: `ValidationError` (400).

**Thứ tự ghi** (`AvatarService.set`):
1. Policy, kiểm dữ liệu.
2. Tải file mới lên Storage.
3. Transaction: khóa hàng `app_user`, đổi `avatar_key`, ghi `audit_log` (`avatar.set`, không chứa nội dung ảnh).
4. Transaction lỗi: cố xóa file mới rồi ném lỗi gốc. Transaction xong: cố xóa file cũ; xóa không được thì ghi log cảnh báo, không báo lỗi người dùng.

Gỡ ảnh: transaction đặt `avatar_key = null` và ghi `audit_log` (`avatar.remove`), rồi cố xóa file. File mồ côi chấp nhận được vì không route nào trả nó ra.

**Giao diện hiện ảnh.** `avatarKey: string | null` thêm vào `CurrentUser`, `AccountView`, `TeamKpiRow`, `TeamMemberKpi`. Người đã rời team hoặc đã xóa trong bảng KPI: `null`.

## 6. Code

- `packages/storage`: interface `FileStorage { put, get, remove }`; `SupabaseFileStorage` gọi REST của Storage bằng `fetch`, có timeout, không thêm dependency. Lỗi không chứa khóa hay URL nội bộ.
- `packages/core`: module `avatars` (`avatar.service.ts`, `avatar.policy.ts`, test); quyền `avatar.set` (chỉ mình) và `avatar.view` trong `policies/permissions.ts`; nối ở `container.ts`.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` đọc lười khi lần đầu dùng Storage, không thêm vào `getEnv()`. Thiếu biến: riêng route avatar trả 500 chung; đăng nhập, KPI, báo cáo và `set-password` vẫn chạy. Đây là ngoại lệ có chủ ý với quy tắc "thiếu biến thì dừng khởi động".
- `packages/db`: `avatar_key` trong `UserRepository` (`columns`, `listActive`, `update`) và truy vấn phiên đăng nhập; sinh lại type.
- `apps/web`: `components/Avatar.tsx` (ảnh hoặc chữ cái đầu) dùng ở mọi chỗ hiện; `initials()` chuyển từ `UserMenu` sang đó. Hàm thu ảnh ở `features/profile/`. `api-client` thêm `me.setAvatar`, `me.removeAvatar`.
- Ảnh trang trí (`alt=""`) vì tên luôn nằm cạnh. Dùng `<img>` thường, không `next/image`: bộ tối ưu ảnh không mang cookie.

## 7. Giao diện

Menu người dùng thêm mục **Ảnh đại diện**, mở hộp thoại:

```
┌ Ảnh đại diện ────────────────────┐
│            ( ảnh 96px )          │
│   [ Chọn ảnh ]   [ Gỡ ảnh ]      │
│   Ảnh được cắt vuông ở giữa.     │
│                  [Hủy]  [Lưu]    │
└──────────────────────────────────┘
```

- Chọn ảnh: xem trước ngay, chưa gửi. Lưu và Gỡ ảnh đều qua `ConfirmDialog`.
- Không có ảnh thì ẩn "Gỡ ảnh". Chưa chọn ảnh mới thì "Lưu" tắt.
- Kích thước: thanh bên 36px, `/accounts` và bảng `/team` 28px, khung chi tiết 40px.
- Mockup (desktop, 375px, sáng và tối) là bước đầu của plan, duyệt xong mới viết code giao diện. Chụp lại sau khi làm. Tauri chưa dựng nên không chụp được.

## 8. Kiểm tra

- Policy: người được phép và người bị chặn cho `avatar.set`; chưa đăng nhập bị 401 ở cả ba route.
- Service: quá cỡ, sai chữ ký, Storage lỗi khi ghi (DB không đổi), transaction lỗi (dọn file mới), xóa file cũ lỗi (vẫn thành công), gỡ hai lần.
- `SupabaseFileStorage`: test với `fetch` giả; chạy thử thật với Supabase local (cần `pnpm supabase start` đầy đủ, không phải `db start`).
- DB: `avatar_key` đọc, ghi; các test hiện có vẫn đạt.
- Web: `Avatar` khi có ảnh, không ảnh, ảnh lỗi; hộp thoại chọn, lưu, gỡ, lỗi.
- Toàn repo: `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm turbo build --filter=@ts24-htkh/web`, `db reset`, `gen:types`, `test:db`, `check:rls`.
- Review bằng subagent, có lượt riêng về bảo mật.

Tài liệu cập nhật cùng PR: `docs/architecture.md` (bỏ nhãn "chưa dựng" của storage), `docs/runbooks/staging.md`. Nhắc cập nhật whiteboard. Không đổi quy tắc phụ thuộc nên không cần ADR.

## 9. Điểm cần người dùng duyệt

1. **Quyền xem:** mọi tài khoản đang hoạt động gọi API xem được ảnh của mọi tài khoản chưa xóa, nếu biết id. Rộng hơn `canSee` (Nhân Viên chỉ thấy chính mình), vì đồng nghiệp cần thấy nhau.
2. **Khóa toàn quyền:** `SUPABASE_SERVICE_ROLE_KEY` vào biến môi trường server Vercel (Sensitive). Người dùng tự đặt, không gửi qua chat.
3. **Xóa hẳn file:** thay hoặc gỡ ảnh sẽ xóa hẳn file cũ khỏi Storage, không xóa mềm, vì là dữ liệu cá nhân.
4. **Tài khoản bị xóa mềm:** ảnh không hiện nữa nhưng file vẫn nằm trong Storage. Tài khoản bị khóa: ảnh vẫn hiện với người khác.
5. **Thứ tự triển khai staging:** chạy migration và tạo bucket **trước** khi merge. Code mới đọc `avatar_key` ở mọi truy vấn người dùng; merge trước migration sẽ làm hỏng đăng nhập staging. Runbook hiện ghi chạy sau khi merge, sẽ sửa. Preview của PR dùng chung Supabase staging nên cũng cần migration trước.
6. **Cache trình duyệt:** ảnh có thể còn trong cache tối đa 1 giờ sau đăng xuất trên máy dùng chung.

## 10. Để người thực thi quyết

Tên file nội bộ, cách đọc body có giới hạn, chất lượng JPEG (miễn dưới 100 KB), cách dọn URL xem trước, cách tách file khi vượt khoảng 200 dòng.
