# TS24-HTKH

Hệ thống báo cáo và hỗ trợ công việc của Phòng Hỗ trợ khách hàng (HTKH), Công ty CP TS24. Có bản web và app desktop Windows, dùng chung một tài khoản và một nguồn dữ liệu.

[![CI](https://github.com/zinxers/TS24-HTKH/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/zinxers/TS24-HTKH/actions/workflows/ci.yml)

Phiên bản hiện tại: [v1.3.3](https://github.com/zinxers/TS24-HTKH/releases/tag/v1.3.3) (30/12/2026). App desktop đánh số phiên bản riêng, xem [Cài app Windows](#cài-app-windows).

![Màn hình Báo cáo KPI](docs/superpowers/specs/gd5-shots/sau/kpi-1440-light.webp)

*Ảnh chụp trên máy local với dữ liệu giả.*

## Mục lục

- [Tính năng](#tính-năng)
- [Cài app Windows](#cài-app-windows)
- [Hướng dẫn sử dụng](#hướng-dẫn-sử-dụng)
- [Cài đặt cho lập trình viên](#cài-đặt-cho-lập-trình-viên)
- [Lệnh thường dùng](#lệnh-thường-dùng)
- [Kiến trúc](#kiến-trúc)
- [Tài liệu](#tài-liệu)
- [Đóng góp](#đóng-góp)
- [Bảo mật](#bảo-mật)
- [Giấy phép](#giấy-phép)

## Tính năng

- **Báo cáo KPI:** nhập ticket đã xử lý bằng tay, dán từ Excel hoặc tải file `.xlsx` lên; xem lại KPI của mình và xuất Excel.
- **KPI theo team:** Quản lý theo dõi team mình, Trưởng phòng xem toàn phòng.
- **TS24 Helpdesk:** tạo ticket hàng loạt từ ảnh hoặc Excel, gửi email thông báo từ Excel, đóng ticket.
- **Lịch làm việc:** xếp lịch trực thứ Bảy và nghỉ chiều theo tuần, quản lý ngày lễ, xuất Excel và kế hoạch năm.
- **Báo cáo tổng hợp:** báo cáo tuần (WR), tháng (MR), quý (QR), năm (YR) theo mẫu Excel có sẵn; đối soát KPI, cảnh báo ticket ghi lặp cùng kênh.
- **Đánh giá nhân viên:** Quản lý chấm 8 điểm (tổng 100) mỗi tháng cho team mình rồi gửi; Trưởng phòng sửa, duyệt và tải Excel theo mẫu.
- **Quản lý tài khoản:** tạo, khóa, đặt lại mật khẩu, bàn giao vai trò Trưởng phòng. Mỗi người tự đổi mật khẩu của mình.

### Phân quyền

| Chức năng | Nhân viên | Quản lý | Trưởng phòng |
|---|---|---|---|
| Gửi KPI, xem KPI của mình, dùng TS24 Helpdesk | Có | Có | Có |
| Xem đơn giá KPI, xem lịch đã công bố | Có | Có | Có |
| KPI theo team, báo cáo WR/MR/QR/YR | Không | Team mình | Toàn phòng |
| Chấm và gửi đánh giá nhân viên | Không | Team mình | Toàn phòng |
| Duyệt, tải Excel đánh giá nhân viên | Không | Không | Có |
| Quản lý tài khoản | Không | Nhân viên team mình | Toàn phòng |
| Đổi đơn giá, sửa và công bố lịch, ngày lễ, đối soát | Không | Không | Có |

## Cài app Windows

Dùng bản web thì không cần cài: mở <https://ts24-htkh.vercel.app>.

1. Vào [trang Releases](https://github.com/zinxers/TS24-HTKH/releases/latest), tải file `TS24-HTKH_<phiên bản>_x64-setup.exe`.
2. Chạy file, không cần quyền admin.
3. Bản cài chưa ký code nên Windows có thể hiện cảnh báo SmartScreen. Chỉ khi file được tải từ đúng trang Releases ở trên, bấm **More info** → **Run anyway**.

App tự kiểm tra và cài bản mới mỗi lần mở. App cần có mạng để hoạt động.

## Hướng dẫn sử dụng

Tài khoản do Quản lý hoặc Trưởng phòng cấp, không có trang tự đăng ký. Quên mật khẩu thì liên hệ Quản lý hoặc Trưởng phòng để đặt lại.

### Mật khẩu và đăng xuất

- **Lần đăng nhập đầu:** mật khẩu do người khác đặt phải đổi ngay, đổi xong mới dùng được hệ thống. Mật khẩu này hết hạn sau 30 ngày; quá hạn thì nhờ Quản lý hoặc Trưởng phòng đặt lại.
- **Tự đổi mật khẩu:** bấm ảnh đại diện ở đầu trang → **Đổi mật khẩu**. Các thiết bị khác sẽ bị đăng xuất.
- **Đăng xuất:** nếu máy còn nháp KPI hoặc lô Excel, hệ thống hỏi giữ hay xóa. Dùng máy chung thì nên chọn **Xóa và đăng xuất**. Lô TS24 đang chạy thì phải dừng lô hoặc đợi xong mới đăng xuất được.

### Gửi báo cáo KPI

1. Mở **Báo cáo KPI**.
2. Thêm dòng bằng **+ Thêm dòng**, **Dán từ Excel** hoặc **Upload file** (có sẵn **Tải file mẫu**).
3. Điền Ticket (dạng `TICKET/số`), Kênh - Tình trạng, Phân loại và Nội dung. Dòng nháp tự lưu trên máy đang dùng.
4. Sửa các dòng báo đỏ, rồi bấm **Gửi** hoặc nhấn `Ctrl+Enter`.
5. Xem lại ở tab **KPI của tôi**.

### Tạo ticket TS24

1. Mở **TS24 Helpdesk** → **Cấu hình TS24**, đăng nhập bằng tài khoản TS24 của bạn và lưu Template. Tài khoản TS24 phải trùng email đăng nhập hệ thống này.
2. Chọn **Tạo từ ảnh**, **Ticket** (Excel) hoặc **Email** (Excel), thả file vào và kiểm tra từng dòng. Khi tạo từ ảnh hoặc ở tab **Ticket**, nếu MST có nhiều khách khớp thì chọn đúng khách ở cột Khách.
3. Bấm nút tạo, rồi xem kết quả: `✓` thành công, `✗` lỗi, `?` không rõ kết quả.

> **Lưu ý:** với dòng `?`, hãy kiểm tra trên TS24 trước khi tạo lại để tránh trùng ticket hoặc gửi trùng email.

### Lịch làm việc và báo cáo

- **Lịch làm việc:** mọi người xem bản đã công bố. Trưởng phòng tạo và sửa bản nháp, xử lý cảnh báo, rồi bấm **Công bố**.
- **Báo cáo tổng hợp:** Quản lý và Trưởng phòng chọn loại báo cáo và kỳ, điền ghi chú, rồi tải file Excel.

### Đánh giá nhân viên

1. Mở **Đánh giá nhân viên**, chọn tháng. Trang mở sẵn ở tháng vừa kết thúc.
2. Nhập điểm từng người. **Tải ĐG tháng trước** điền sẵn điểm và phần công việc của tháng liền trước.
3. Bấm **Lưu**. Khi mọi người đủ điểm, Quản lý bấm **Gửi Trưởng phòng**; gửi rồi thì chỉ Trưởng phòng sửa được.
4. Trưởng phòng bấm **Duyệt** khi các team đã gửi đủ, rồi **Tải Excel bản đã duyệt**. Sửa sau khi duyệt thì bấm **Duyệt lại** để file lấy số mới.

Mã NV trong file Excel lấy từ tài khoản, Trưởng phòng nhập ở **Quản lý tài khoản**.

### Cách tính kỳ

| Kỳ | Khoảng ngày |
|---|---|
| Tuần | Thứ Sáu tuần trước đến hết thứ Năm |
| Tháng N | Ngày 16 tháng N-1 đến hết ngày 15 tháng N |
| Quý 1 | 16/12 năm trước đến 15/03 |
| Quý 2 | 16/03 đến 15/06 |
| Quý 3 | 16/06 đến 15/09 |
| Quý 4 | 16/09 đến 15/12 |
| Năm N | 16/12 năm N-1 đến hết 15/12 năm N |

Nhấn `Ctrl+K` ở bất kỳ trang nào để tìm và chuyển trang nhanh.

## Cài đặt cho lập trình viên

### Yêu cầu

- Node.js 26 trở lên
- pnpm 12 (phiên bản chính xác ở trường `packageManager` trong `package.json`)
- Docker đang chạy (cho Supabase local)
- Chỉ khi phát triển app desktop: Windows, Rust stable, MSVC build tools, WebView2

### Các bước

Lệnh dưới đây viết cho PowerShell.

**1. Tải mã nguồn và cài dependency**

```powershell
git clone https://github.com/zinxers/TS24-HTKH.git
cd TS24-HTKH
pnpm install
```

**2. Chạy database local**

```powershell
pnpm supabase start
```

Lần chạy đầu tự áp migration và nạp dữ liệu giả từ `supabase/seed.sql`.

**3. Tạo file biến môi trường**

```powershell
Copy-Item .env.example apps/web/.env.local
```

Điền `apps/web/.env.local` (file này đã nằm trong `.gitignore`, không commit):

| Biến | Giá trị local | Cần cho |
|---|---|---|
| `DATABASE_URL` | `postgresql://ts24_app:ts24_app_dev@127.0.0.1:54322/postgres` | Bắt buộc |
| `SESSION_SECRET` | Chuỗi ngẫu nhiên ít nhất 32 byte | Bắt buộc |
| `SUPABASE_URL` | `http://127.0.0.1:54321` | Ảnh đại diện |
| `SUPABASE_SERVICE_ROLE_KEY` | Khóa secret (service role) in ra từ `pnpm supabase status` | Ảnh đại diện |
| `TS24_URL`, `TS24_DB` | Địa chỉ và tên database của máy chủ TS24 (Odoo) | TS24 Helpdesk |
| `TS24_SESSION_KEY` | Base64 của đúng 32 byte ngẫu nhiên | TS24 Helpdesk |

Thiếu nhóm biến ảnh đại diện hoặc TS24 thì chỉ chức năng đó báo lỗi. TS24 không có máy chủ giả: điền địa chỉ thật thì ticket và email tạo từ máy local cũng là thật.

Tạo `SESSION_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Tạo `TS24_SESSION_KEY`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

**4. Chạy web**

```powershell
pnpm turbo dev --filter=@ts24-htkh/web
```

Mở <http://localhost:3000> và đăng nhập bằng một tài khoản mẫu, mật khẩu chung `matkhau-dev-ts24` (chỉ có ở local):

| Email | Vai trò |
|---|---|
| `truong.phong@example.com` | Trưởng phòng |
| `quan.ly.1@example.com` | Quản lý |
| `nhan.vien.1a@example.com` | Nhân viên |

**5. Chạy app desktop (tùy chọn)**

Giữ web ở bước 4 đang chạy, mở terminal khác:

```powershell
pnpm --filter @ts24-htkh/desktop dev:desktop
```

Chi tiết: [apps/desktop/README.md](apps/desktop/README.md).

## Lệnh thường dùng

| Việc | Lệnh |
|---|---|
| Lint, kiểm kiểu, test toàn repo | `pnpm turbo lint typecheck test` |
| Kiểm ranh giới giữa các lớp | `pnpm depcruise` |
| Test database (cần Supabase local) | `pnpm --filter @ts24-htkh/db test:db` |
| Kiểm RLS | `pnpm check:rls` |
| Tạo migration | `pnpm supabase migration new <ten_ngan>` |
| Sinh lại type từ database | `pnpm --filter @ts24-htkh/db gen:types` |
| Build web | `pnpm turbo build --filter=@ts24-htkh/web` |
| Dựng lại database local (xóa hết dữ liệu local) | `pnpm supabase db reset` |
| Dừng database local | `pnpm supabase stop` |

## Kiến trúc

Monorepo pnpm + Turborepo, TypeScript `strict`. Web dùng Next.js và React, desktop dùng Tauri 2, dữ liệu ở PostgreSQL và Supabase Storage.

```
apps/web               Giao diện và API (/api/v1), Next.js
apps/desktop           App Windows: vỏ Tauri mở bản web
packages/core          Nghiệp vụ, phân quyền, tích hợp TS24
packages/db            Kết nối và truy vấn PostgreSQL
packages/storage       Lưu file (ảnh đại diện)
packages/shared        Logic thuần, hằng số, schema zod
packages/xlsx-report   Đọc và điền file Excel
packages/platform      Khác biệt giữa web và desktop (lưu file)
packages/config        Cấu hình tsconfig, eslint, prettier
supabase/              Migration, dữ liệu giả, cấu hình local
templates/             File Excel mẫu
tools/set-password     CLI đặt mật khẩu khẩn cấp
```

Luồng chính: giao diện → API → `core` → `db` / `storage`. Quy tắc phụ thuộc được CI kiểm tra bằng `pnpm depcruise`.

## Tài liệu

- [Kiến trúc](docs/architecture.md) và [các quyết định kiến trúc (ADR)](docs/adr/)
- [Thuật ngữ](docs/GLOSSARY.md)
- Quy tắc nghiệp vụ: [KPI](docs/specs/kpi.md), [kỳ TS24](docs/specs/ky-ts24.md), [lịch làm việc](docs/specs/lich-lam-viec.md), [báo cáo WR/MR/QR/YR](docs/specs/bao-cao-wr-mr-qr.md), [đối soát](docs/specs/doi-soat.md), [đánh giá nhân viên](docs/specs/danh-gia-nhan-vien.md), [TS24](docs/specs/ts24.md)
- Vận hành: [production](docs/runbooks/production.md), [phát hành desktop](docs/runbooks/phat-hanh-desktop.md), [khôi phục bản sao lưu](docs/runbooks/khoi-phuc-backup.md), [đặt mật khẩu](docs/runbooks/dat-mat-khau.md)

## Đóng góp

1. Tạo nhánh `feat/...`, `fix/...` hoặc `chore/...` từ `main`.
2. Viết commit theo Conventional Commits, scope là package, ví dụ `feat(core): soft delete tài khoản`.
3. Chạy `pnpm turbo lint typecheck test` và `pnpm depcruise`.
4. Mở pull request vào `main`; CI phải đạt trước khi merge.

Bản Preview của pull request dùng chung database production: chỉ xem, không thử thao tác ghi. Muốn thử ghi thì chạy local.

## Bảo mật

Không commit file `.env*` (trừ `.env.example`), khóa, mật khẩu, dữ liệu thật hay bản sao lưu. Phát hiện lỗ hổng thì báo riêng cho chủ repo, không mở issue công khai.

## Giấy phép

Bản quyền © 2026 Nguyen Bao Nguyen Minh. Phát hành theo [PolyForm Noncommercial License 1.0.0](LICENSE.md).

- **Được phép:** dùng, sửa, phát triển tiếp và chia sẻ cho mục đích phi thương mại, gồm nghiên cứu và học tập.
- **Khi chia sẻ:** gửi kèm giấy phép (hoặc đường dẫn tới giấy phép) và dòng `Required Notice` ở đầu file `LICENSE.md`.
- **Không được phép:** dùng cho mục đích thương mại khi chưa có sự đồng ý riêng của chủ sở hữu.

Giấy phép không áp dụng cho thành phần của bên thứ ba và tên, logo, nhãn hiệu TS24. Phần tóm tắt này chỉ để tham khảo; khi có khác biệt, văn bản trong `LICENSE.md` là bản có hiệu lực.
