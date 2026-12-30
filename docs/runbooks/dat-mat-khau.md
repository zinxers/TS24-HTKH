# Runbook: đặt mật khẩu, `SESSION_SECRET`, tài khoản bị tạm chặn

Dành cho người vận hành. Quyết định nền: ADR-0008, ADR-0009, ADR-0019, ADR-0021.

**Tự đổi mật khẩu:** ai cũng tự đổi được, gồm Trưởng phòng: bấm ảnh đại diện ở đầu trang → "Đổi mật khẩu", nhập mật khẩu hiện tại rồi mật khẩu mới. Phiên đang dùng ở lại, các thiết bị khác bị đăng xuất. Nhập sai mật khẩu hiện tại đếm chung với đăng nhập sai (mục 3).

**Đặt hộ khi quên mật khẩu:** đặt mật khẩu trên trang `/accounts` (menu ⋯ → "Đặt mật khẩu…"). Trưởng phòng đặt cho mọi người trừ chính mình; Quản lý đặt cho Nhân Viên team mình. Đặt xong, mọi phiên cũ, gồm phiên TS24, bị xóa và bộ đếm sai về 0; người đó đăng nhập lại web và TS24.

**Mật khẩu đặt hộ phải đổi ở lần đăng nhập đầu**, kể cả khi đặt bằng CLI: đăng nhập xong app chỉ hiện hộp đổi mật khẩu, đổi xong mới dùng được. Tài khoản chưa đổi thì chưa nâng lên Quản lý hay nhận bàn giao Trưởng phòng được. Người nhận không đăng nhập được bằng mật khẩu vừa đặt thì đặt lại ngay.

**Mật khẩu đặt hộ có hạn 30 ngày:** quá hạn mà chưa đổi thì đăng nhập báo "Mật khẩu tạm đã hết hạn. Nhờ Quản lý hoặc Trưởng phòng đặt lại."; đặt lại ở `/accounts` thì hạn tính lại từ đầu. Trưởng phòng quá hạn thì dùng CLI (mục 2).

**CLI (mục 2) chỉ dùng khi khẩn cấp:** chưa có ai đăng nhập được với quyền phù hợp, hoặc Trưởng phòng quên mật khẩu của chính mình (còn nhớ thì tự đổi trên giao diện).

## 1. Tạo `SESSION_SECRET`

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

- Mỗi môi trường (local, production) một giá trị riêng, ít nhất 32 byte.
- Local: ghi vào `apps/web/.env.local` (đã gitignore). Production: biến môi trường Vercel, GitHub Secrets. Không bao giờ đưa vào repo, log hay chat.
- Web và `tools/set-password` phải dùng **cùng** giá trị của môi trường đó.
- **Đổi `SESSION_SECRET` = đăng xuất mọi người.** Chỉ đổi khi nghi lộ, và báo trước cho nhân viên.

## 2. Đặt (hoặc đặt lại) mật khẩu cho một tài khoản

1. Production: đặt `DATABASE_URL` (role `ts24_app` của môi trường đó) và `SESSION_SECRET` trong phiên PowerShell. Local: bỏ qua, lệnh tự nạp `apps/web/.env.local` (biến đặt sẵn trong phiên được ưu tiên hơn file).

2. Chạy lệnh **trong PowerShell hoặc cmd** (Git Bash không ẩn được ký tự nên lệnh từ chối), nhập mật khẩu hai lần (không hiện ký tự):

   ```powershell
   pnpm --filter @ts24-htkh/set-password start nhan.vien@ts24.com.vn
   ```

   Lệnh in `Cơ sở dữ liệu: <host:port>` trước khi hỏi mật khẩu. **Kiểm đúng máy chủ** (local là `127.0.0.1:54322`); sai thì bấm Ctrl+C.

3. Kết quả đúng: `Đã đặt mật khẩu cho <email>, các phiên cũ đã bị đăng xuất`. Mọi phiên cũ, gồm phiên TS24, bị xóa; bộ đếm sai và tạm chặn về 0. Người đó phải đổi mật khẩu ở lần đăng nhập đầu.

- Mật khẩu 8–128 ký tự. Không truyền mật khẩu trên dòng lệnh (lệnh từ chối).
- Gửi mật khẩu cho nhân viên qua kênh riêng, không gửi kèm email đăng nhập trong cùng tin.
- Production: chỉ chạy khi Trưởng phòng yêu cầu.

## 3. Tài khoản bị tạm chặn

Triệu chứng: nhân viên thấy "Nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút" (sau 10 lần sai).

- Cách 1: chờ 15 phút rồi đăng nhập lại bằng mật khẩu đúng.
- Cách 2: quên mật khẩu → Quản lý hoặc Trưởng phòng đặt lại trên `/accounts` (đồng thời bỏ chặn); khẩn cấp thì dùng mục 2.

Khác với "Tài khoản đã bị khóa, liên hệ Quản lý hoặc Trưởng phòng": đó là `status = 'locked'` do quản lý đặt; đặt lại mật khẩu **không** mở khóa.

## 4. Local

Seed (`supabase/seed.sql`) đặt mật khẩu dev công khai `matkhau-dev-ts24` cho mọi tài khoản mẫu, chỉ dùng ở máy local.
