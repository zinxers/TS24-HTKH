# Ghi nhớ đăng nhập trên máy này: thiết kế

- Ngày: 2026-12-16
- Trạng thái: Đã duyệt (mẫu giao diện, spec) 2026-12-16
- ADR: `docs/adr/0014-ghi-nho-dang-nhap.md` (sửa ADR-0008)
- Mẫu giao diện: `2026-12-16-ghi-nho-dang-nhap-mockup.html` (đã duyệt 2026-12-16; web 1440, web 375px, cỡ cửa sổ app 1280×800)

## 1. Mục đích

Người dùng phải gõ lại mật khẩu mỗi lần mở trình duyệt hoặc app desktop, vì cookie phiên không có `Max-Age` (ADR-0008).
Thêm ô tick **"Ghi nhớ đăng nhập trên máy này"** ở màn đăng nhập: có tick thì phiên sống lâu hơn và còn sau khi tắt trình duyệt/app.
**Không lưu mật khẩu** ở đâu cả.

### Mục tiêu
- Có tick: không phải đăng nhập lại trong tối đa 30 ngày nếu vẫn dùng ít nhất 7 ngày một lần.
- Không tick: giữ y như hiện tại.
- Web và app desktop (Tauri, mở cùng trang web) chạy giống nhau, không sửa `apps/desktop`.

### Không làm
- Lưu mật khẩu (localStorage, WebView2 password autosave): đã loại.
- Nút "Đăng xuất mọi máy", danh sách phiên đang mở.
- Cấu hình thời hạn qua biến môi trường hay màn hình.

### Không được xảy ra
- Đăng xuất, khóa tài khoản, đặt lại mật khẩu, đổi vai trò/team không cắt được phiên ghi nhớ.
- Phiên cũ (trước migration) đổi hành vi.
- Client tự kéo dài phiên bằng cách sửa cookie.

## 2. Quyết định đã chốt với người dùng (2026-12-16)

| Câu hỏi | Chọn |
|---|---|
| Thời hạn phiên ghi nhớ | Hết nếu **7 ngày** không dùng; tối đa **30 ngày** kể từ lúc đăng nhập |
| Trạng thái ô tick khi mở trang | **Nhớ lựa chọn lần trước** trên máy (localStorage chỉ lưu đúng/sai) |
| Đặt lại mật khẩu | Giữ như hiện tại: hủy mọi phiên của người đó, kể cả phiên ghi nhớ |
| Cách lưu | **A**: thêm cột `remember boolean` vào `user_session`; thời hạn là hằng trong code |
| Giao diện | Theo mẫu đã duyệt |

## 3. Phương án đã cân nhắc

| Phương án | Đánh đổi | Kết quả |
|---|---|---|
| **A. Cột `remember boolean`**, hằng 7/30 ngày trong `auth.service.ts` | Migration nhỏ, phiên cũ = `false`. Đổi thời hạn phải sửa code | **Chọn** |
| B. Cột `idle_seconds` + `absolute_expires_at` mỗi phiên | Mỗi phiên tự mang luật; thêm 2 cột và ràng buộc không ai cần | Không chọn |
| C. Chỉ đặt `Max-Age` cho cookie, DB không biết | Phiên DB vẫn hết sau 6 giờ nên cookie lâu vô ích; client sửa cookie được | Loại |
| Bật lưu mật khẩu WebView2 | Chỉ desktop, phải gọi API WebView2 từ Rust; vẫn là lưu mật khẩu | Loại |
| Lưu mật khẩu localStorage | Không an toàn | Loại |

## 4. Hành vi

### 4.1. Phiên

| | Không tick (như cũ) | Có tick |
|---|---|---|
| Cookie `__Host-ts24-htkh-session` | `HttpOnly; Secure; SameSite=Lax; Path=/`, không `Max-Age` | Như cũ + `Max-Age=2592000` (30 ngày), đặt một lần lúc đăng nhập, không gia hạn |
| `user_session.remember` | `false` | `true` |
| Hết hạn không dùng | 6 giờ | 7 ngày |
| Hạn tối đa | Không có (như ADR-0008) | `created_at + 30 ngày` |
| Gia hạn trượt | Tối đa mỗi 5 phút ghi DB một lần | Như vậy, nhưng không vượt hạn tối đa |

Hằng trong `packages/core/src/modules/auth/auth.service.ts`:
- `SESSION_IDLE_SECONDS = 21600` (giữ nguyên)
- `REMEMBER_IDLE_SECONDS = 604800` (7 ngày)
- `REMEMBER_MAX_SECONDS = 2592000` (30 ngày; route dùng làm `Max-Age` cookie)

Hạn mới của một phiên tại thời điểm `now`:
- không ghi nhớ: `now + 6h`
- ghi nhớ: `min(now + 7 ngày, created_at + 30 ngày)`

Gia hạn trong `authenticate`: lần gia hạn trước suy ra bằng `expires_at − idle(remember)`. Chỉ ghi DB khi đã quá 5 phút **và** hạn mới lớn hơn `expires_at` hiện tại. Nhờ vậy phiên đã chạm hạn tối đa không ghi DB mỗi request.

Cookie 30 ngày có thể còn sau khi phiên DB hết (7 ngày không dùng). Khi đó API trả 401 `Phiên đăng nhập đã hết hạn…` như hiện nay khi phiên DB hết; không cần xử lý mới.

### 4.2. Cắt phiên (không đổi)
Đăng xuất xóa dòng phiên và xóa cookie (`maxAge: 0` xóa được cả cookie có `Max-Age`). Khóa tài khoản, đặt lại mật khẩu, đổi vai trò/team, bàn giao Trưởng phòng gọi `sessions.deleteByUser` như cũ, nên phiên ghi nhớ cũng bị xóa. Đổi `SESSION_SECRET` vẫn đăng xuất mọi người.

### 4.3. API
`POST /api/v1/auth/login` nhận thêm `remember` (boolean, không bắt buộc, mặc định `false`). Schema `loginSchema` ở `packages/shared/src/schemas/auth.ts`: `remember: z.boolean().default(false)`. Client cũ không gửi `remember` vẫn chạy như trước.

### 4.4. Giao diện (`apps/web/src/features/auth/LoginForm.tsx`, `apps/web/src/app/login.css`)
- Dòng `label.login-remember` nằm giữa ô mật khẩu và nút Đăng nhập (trước khối lỗi). Checkbox gốc, `accent-color: var(--l-sky)`.
- Nhãn: "Ghi nhớ đăng nhập trên máy này". Dòng nhỏ: "Giữ đăng nhập tới 30 ngày. Không chọn khi dùng máy chung."
- Lúc mở trang ô tick không được chọn. Sau khi mount, đọc localStorage khóa `ts24-htkh:login-remember` (`'1'` thì tick). Đọc trong `useEffect` để không lệch giữa HTML server và client.
- Ghi khóa đó khi người dùng đổi ô tick. Chỉ lưu `'1'`/`'0'`, không lưu email hay mật khẩu. localStorage lỗi (chế độ riêng tư) thì bỏ qua.
- Checkbox bị `disabled` khi đang gửi, như các ô khác.
- CSS theo đúng mẫu: `.login-remember`, `input`, `span`, `small`; dùng biến `--l-text`, `--l-faint`, `--l-sky` có sẵn.

### 4.5. Desktop
Không sửa `apps/desktop`. WebView2 giữ cookie có `Max-Age` trong thư mục dữ liệu của app (hồ sơ người dùng Windows) qua các lần tắt mở. Cần chạy thử `tauri dev`: đăng nhập có tick, tắt app, mở lại thì vẫn vào thẳng.

## 5. Dữ liệu

Migration mới (`pnpm supabase migration new user_session_remember`):

```sql
alter table public.user_session add column remember boolean not null default false;
```

- Dòng cũ nhận `false`, hành vi giữ nguyên. Cột có default nên bản web cũ vẫn insert được trong lúc deploy.
- RLS đã bật cho bảng, policy `user_session_ts24_app` áp cho mọi cột; quyền `ts24_app` không đổi.
- Rollback: trả code về bản cũ trước, rồi `alter table public.user_session drop column remember;`. Code cũ suy lần gia hạn trước bằng `expires_at − 6h` nên không gia hạn phiên ghi nhớ còn hạn; các phiên này tự hết ở `expires_at` hiện có (tối đa 7 ngày).
- Sinh lại `packages/db/src/types.generated.ts`.

`SessionRepository` (`packages/db/src/repositories/session.repository.ts`):
- `create(userId, tokenHash, expiresAt, remember)`.
- `findActiveWithUser` trả thêm `remember` (boolean) và `createdAt` (chuỗi, như `expiresAt`; service đọc bằng `Date.parse`).

## 6. Bảo mật và rủi ro

- **Máy dùng chung**: người sau mở trình duyệt/app là vào thẳng tài khoản người trước, tối đa 30 ngày. Giảm bằng: mặc định không tick ở lần đầu, dòng nhắc "Không chọn khi dùng máy chung", đăng xuất cắt phiên ngay. Người dùng nhớ đăng xuất là việc của họ; chấp nhận.
- **Lựa chọn được nhớ**: người đã tick một lần thì lần sau ô tick đã chọn sẵn trên máy đó. Người khác đăng nhập trên cùng máy sẽ thấy ô đã tick. Chấp nhận vì người dùng chọn "nhớ lựa chọn lần trước"; dòng nhắc vẫn hiện.
- **Cookie lộ**: cookie sống lâu hơn nên token bị lấy cắp dùng được lâu hơn (tối đa 30 ngày thay vì tới khi đóng trình duyệt). Giữ `HttpOnly` (JS không đọc được), `Secure`, `SameSite=Lax`; DB chỉ lưu HMAC của token; Trưởng phòng/Quản lý khóa tài khoản là cắt ngay.
- Thời hạn do server quyết: cookie chỉ mang token, cờ `remember` nằm trong DB. Sửa `Max-Age` cookie phía client không kéo dài được phiên DB.
- **Hạn 30 ngày chỉ chặn trong code** (`AuthService`), không chặn trong SQL, vì repository không chứa luật nghiệp vụ. Nếu bản web cũ và bản mới cùng chạy trên một DB **và** cùng tên miền cookie, bản cũ có thể gia hạn phiên ghi nhớ theo 6 giờ vượt quá 30 ngày. Hiện không xảy ra: Preview và staging dùng chung DB nhưng khác tên miền. Khi dựng production phải giữ điều kiện này.
- Không đổi CSP, capabilities Tauri, quyền DB.

## 7. Kiểm thử

- `packages/shared`: schema nhận `remember`, mặc định `false`, từ chối kiểu không phải boolean.
- `packages/core` `auth.service.test.ts`:
  - đăng nhập không tick: phiên `remember=false`, hạn `now + 6h` (giữ test cũ);
  - đăng nhập có tick: `remember=true`, hạn `now + 7 ngày`;
  - `authenticate` phiên ghi nhớ: gia hạn tới `now + 7 ngày`; gần mốc 30 ngày thì dừng ở `created_at + 30 ngày`; đã chạm hạn tối đa thì không gọi `extend`;
  - phiên không ghi nhớ gia hạn như cũ.
- `packages/db` `auth.db.test.ts`: `create` có `remember`, `findActiveWithUser` trả `remember`, `createdAt`; dòng không truyền cờ mặc định `false`.
- `apps/web`: `session-cookie` có `maxAge` 2592000 khi ghi nhớ, không có khi không; route login chuyển `remember` vào service và cookie; `LoginForm`: gửi `remember`, đọc/ghi localStorage, checkbox `disabled` khi đang gửi.
- Thủ công: web desktop, 375px, `tauri dev` (tắt mở app vẫn đăng nhập); đăng xuất rồi mở lại phải đăng nhập.

## 8. Phần để người thực hiện quyết
- Tên hàm/biến nội bộ, cách tách test.
- Thứ tự tham số `create` (miễn mọi nơi gọi được sửa).

## 9. Tài liệu cần sửa cùng PR
- ADR mới `docs/adr/0014-ghi-nho-dang-nhap.md`; ADR-0008 đổi trạng thái thành "Một phần được sửa bởi ADR-0014" và trỏ sang.
- `docs/architecture.md`: không đổi lớp hay phụ thuộc; không cần sửa `.dependency-cruiser.cjs`, không cần cập nhật Whiteboard.
