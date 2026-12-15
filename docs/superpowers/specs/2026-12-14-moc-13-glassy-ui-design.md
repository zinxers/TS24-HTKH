# Mốc 13: Giao diện kính mờ (theo Glassy Dashboard v2)

Ngày: 2026-12-14 · Nhánh: `feat/moc-13-glassy-ui` · Trạng thái: chờ duyệt

## 1. Mục đích

Làm lại toàn bộ giao diện web TS24-HTKH cho giống nhất mẫu "Glassy Dashboard v2" (codexrui.com, mục Full preview): ảnh nền, AppBar, thanh điều hướng, nút, hộp thoại, thông báo, form đăng nhập, chuyển động, hover, loading, nút đóng.

Cách làm (người dùng chọn 2026-12-14): tham khảo trực tiếp mẫu trên trình duyệt, **tự viết CSS/component cho dự án**. Không chép mã, không dùng ảnh của CodeXr (component trả phí, repo này public). Số đo dưới đây lấy từ computed style của mẫu.

Giữ nguyên: mọi chức năng, API, quyền, chữ tiếng Việt, luồng xác nhận `ConfirmDialog`, test hành vi hiện có. Chỉ đổi lớp giao diện (`apps/web/src`), không đụng `packages/*`.

## 2. Quyết định của người dùng

| Câu hỏi | Chọn |
|---|---|
| Nguồn thiết kế | Tự viết CSS/component, tham khảo mẫu trên browser |
| Dock dưới | Tab con của mục đang mở |
| Ô giữa AppBar | Bảng lệnh Ctrl+K (đi nhanh tới trang) |
| Theme tối | Làm bản tối cùng ngôn ngữ, giữ menu Sáng/Tối/Hệ thống |
| Ảnh nền | Ảnh stock miễn phí (Unsplash License), ghi nguồn trong repo |

## 3. Khung app

```
┌──────────────────────────── AppBar (pill kính khói) ───────────────────────────┐
│ (avatar) Chào buổi sáng, <Tên>     [● Tìm trang, thao tác…   Ctrl K]   (☀) (🔔?)│
└────────────────────────────────────────────────────────────────────────────────┘
 ┌──┐ ┌──────────────────────── Panel kính lớn (radius 42) ─────────────────────┐
 │⌂ │ │ Tiêu đề trang 44px                                                       │
 │▤ │ │ mô tả                                                                    │
 │◎ │ │  [card] [card] [card]                                                    │
 │▦ │ │  [bảng]                                                                  │
 │… │ │                                                                          │
 └──┘ └──────────────────────────────────────────────────────────────────────────┘
            ┌──────── Dock tab con (pill kính khói, nổi đáy) ────────┐ (+)
            │ (Báo cáo KPI) KPI của tôi  Đơn giá  Theo team          │
            └────────────────────────────────────────────────────────┘
```

- **Rail** (thay `Sidebar`): pill kính khói rộng 68, nút tròn 50 chỉ icon, chỉ báo đang chọn là vòng trắng trượt dọc (transform .6s `--ease`), hover nền trắng 20% + scale 1.06. Tooltip nhãn khi hover/focus. Tâm rail nằm đúng mép trái panel (nửa ngoài, nửa trong); AppBar thẳng mép trái với panel, không với rail. Mục: Trang chủ, KPI (`/kpi*`, `/team`), TS24 Helpdesk, Lịch làm việc, Báo cáo tổng hợp (lead), Quản lý tài khoản (lead). Đầu rail, trên nút Trang chủ: logo khiên (`ShieldMark`, không có chữ), màu theo theme qua token `--logo-shield-l/r`, `--logo-check` (sáng: navy + teal, tick trắng; tối: trắng + teal, tick navy). Bỏ thu gọn/mở rộng sidebar (rail luôn gọn), bỏ cookie `sidebar`.
- **AppBar**: pill kính khói cao 62 trên cùng, chữ trắng. Trái: avatar 54 + lời chào theo giờ + tên (mở `UserMenu` khi bấm). Giữa: ô Ctrl+K (orb tròn + chữ gợi ý gõ dần). Phải: nút tròn trắng 54 mở `ThemeMenu`. Không có chuông (app chưa có thông báo).
- **Dock tab con**: chỉ hiện khi mục có tab con. KPI: Báo cáo KPI · KPI của tôi · Đơn giá KPI · KPI theo team (lead). TS24: Tạo từ ảnh · Ticket · Email · Đóng ticket (N) · Cài đặt (thay nhóm nút trên AppBar của Mốc 12a, giữ `aria-label="TS24 Helpdesk"`, `aria-current`, số N). Chỉ báo trắng trượt ngang (transform + width .55s).
- **Panel**: kính trắng 14% blur 44, radius 42; cả trang cuộn như mẫu (không cuộn trong panel), dock cố định đáy. Bề rộng theo mẫu: khung chiếm khoảng 88% màn hình, `width: min(100% - 2*clamp(16px, 6vw, 140px), 1720px)` (1440 → panel ~1230; 1920 → ~1680), thay `--page-max: 1440px`.

## 4. Token (thay `globals.css`)

| Token | Sáng | Tối (đề xuất) |
|---|---|---|
| Ảnh nền | ảnh nội thất ấm + veil `rgba(40,30,20,.08→.22)` | ảnh tối hơn + veil `rgba(10,8,6,.45→.65)` |
| `--chrome` (AppBar, rail, dock) | `rgba(98,90,82,.55)` (.30 ở mẫu; nâng lên .55 để chữ trắng đạt tương phản trên vùng ảnh sáng) blur(30) saturate(1.6) | `rgba(28,24,20,.45)` |
| `--panel` | `rgba(255,255,255,.14)` blur(44) | `rgba(20,18,16,.38)` |
| `--card` | `rgba(255,255,255,.42)` | `rgba(255,255,255,.08)` |
| `--edge` viền kính | `1.25px rgba(255,255,255,.55)` | `rgba(255,255,255,.14)` |
| `--glass-strong` (dialog, menu) | `rgba(250,248,245,.80)` | `rgba(36,32,28,.82)` |
| `--ink` / `--ink-2` / `--muted` | `#161412` / `#2f2b27` / `#4b4640` | `#f5f1ec` / `#e4ddd4` / `#b9b0a5` |
| `--solid` (nút chính, toast) | `#181818` | `#f5f1ec` (chữ `#161412`) |
| `--accent` (teal) | `#14917f` | `#3fc2ad` |
| `--focus` (vòng focus, chấm báo) | `#ef6537` | `#f68b5f` |
| Trạng thái | xanh `#23a15b`/`#e5f6eb`, đỏ `#e5484d`/`#fde9e9`, vàng `#f0b400`/`#fdf4d6`, lam `#3f74f6`/`#e8effe` | cùng màu, nền 16% |
| Bo góc | 42 panel · 24 dialog · 22 card · 16 bảng · 12 tile · 9 nút nhỏ · 999 nút, pill | |
| Bóng | card `inset 0 1px 0 rgba(255,255,255,.6), 0 18px 40px -30px rgba(50,36,22,.5)`; nổi `0 30px 70px -22px rgba(30,22,14,.42), 0 4px 14px -6px rgba(30,22,14,.12)` | |
| Font | Inter (tự host qua `next/font`, subset `vietnamese`) 14px gốc; H1 44/500 −1.4; số lớn 29.5/600 −0.6; nhãn card 16 | |
| Ease | `--ease cubic-bezier(.22,1,.36,1)`, `--spring cubic-bezier(.34,1.56,.64,1)` | |

Tương phản: chữ `--ink` trên card trắng 42% đạt AA; chữ trắng trên `--chrome` cần veil, kiểm bằng ảnh thật ở 3 vị trí (sáng nhất của ảnh). `prefers-reduced-transparency`: kính thành nền đặc `--glass-strong`.

## 5. Component

| Phần | Mới |
|---|---|
| Nút chính | `.btn.solid` đen 48 cao, radius 999, 17/500 (trang dày dữ liệu dùng cỡ 40/15); hover nhấc 1px + bóng; nhấn scale .97 |
| Nút phụ | `.btn.soft` `#f3f3f3`; hover trắng 70% |
| Nút nhỏ, chip chọn | nền card, viền `rgba(40,30,20,.12)`, radius 9, cao 32, 13/500 |
| Ô tìm, nút ghost | viền mảnh, radius 999, cao 47; focus viền đậm + bóng mờ |
| Ô nhập form | nền trắng 50%, radius 12, viền mảnh; focus vòng `--focus` |
| Card | kính 42%, radius 22, padding 18; thẻ số liệu trang chủ theo stat tile của mẫu (thẻ nổi bật nền teal gradient, icon tròn xoay nhẹ khi hover) |
| Bảng | khung viền 1.25 radius 16, header nền trắng 50% 13.5 xám, dòng 54 cao, hover pha trắng |
| Chip tăng/giảm | radius 6, 12/500, nền xanh/đỏ nhạt |
| `ConfirmDialog`, `FormDialog` | veil `rgba(20,14,8,.22)` blur 6 fadeIn .3s; hộp kính `--glass-strong` radius 24, bóng nổi, vào bằng spring (y 30, scale .94, .45s); nút đóng × tròn góc phải; nút hành động `.btn` |
| Menu (UserMenu, ThemeMenu, RowMenu) | kính `--glass-strong` radius 14, dòng radius 10, dòng chọn trắng 50% |
| Thông báo chung (`notice`) | toast đen 84% + blur, radius 18, rộng 340, góc dưới phải (mobile trên dock), icon tròn màu, nút × mờ .5→1; vẫn `role="alert"`, tự ẩn khi đổi trang như hiện nay |
| Lỗi tại chỗ, banner | chip đỏ nhạt radius 12 |
| Loading | skeleton ánh trắng trên kính; nút đang chạy giữ `BusyLabel` (vòng xoay mảnh) |
| Thanh lô (tạo ticket, gửi mail) | pill đen 84% nổi đáy như bulk-bar mẫu |
| Bảng lệnh Ctrl+K | hộp kính 600 rộng, ô nhập 64 cao, nhóm "Trang"/"Thao tác", dòng 54 radius 14, phím ↑↓ Enter Esc; chỉ liệt kê trang người dùng được thấy (dùng `navFor`) |
| Trang đăng nhập | nền ảnh + veil, form là card kính giữa màn (logo, 2 ô, nút đen full), lỗi chip đỏ |

## 6. Chuyển động

Thay `motion.css` theo mẫu: vào trang `rise` (y12, blur 6, .7s); card `cardIn` (y22, scale .975, .75s, so le 60ms); stat `tileIn`; dòng bảng `rowIn` (y10 + clip-path, so le 30ms, tối đa 12 dòng); tiêu đề H1 hiện từng chữ `wordIn` (.9s); avatar, nút tròn `popIn`; rail `railRise`. Chỉ báo rail/dock trượt bằng transform. `prefers-reduced-motion`: chỉ fade, không transform/blur. Giữ thư viện `motion` cho rail/dock chỉ báo và toast ra.

## 7. Responsive

- ≥ 1180: như sơ đồ mục 3.
- 768–1179: card xếp 2 cột, ô Ctrl+K hẹp lại.
- < 768 (375): AppBar thành khối kính 2 hàng (avatar + tên + nút theme / ô Ctrl+K); dock tab con nằm ngay dưới AppBar, cuộn ngang, tab đang chọn tự cuộn vào; rail thành dock ngang nổi đáy (icon); panel radius 28, padding 16; card 1 cột; bỏ `Drawer`.

## 8. Ảnh nền

Ứng viên: Unsplash `photo-1693578616322-c8abe6c7393d` (phòng khách tông ấm xám gỗ). Bản build kiểm trang ảnh ghi "Free to use under the Unsplash License" (không phải Unsplash+), tải bản 2400px, nén webp ≤ 250 KB (bản tối chỉnh sáng bằng CSS veil, không cần ảnh thứ hai), lưu `apps/web/public/bg/wallpaper.webp`, ghi tác giả + link trong `apps/web/public/bg/CREDITS.md`.

## 9. Phạm vi file

- Thay: `app/globals.css`, `shell.css`, `controls.css`, `dialogs.css`, `motion.css`, `login.css`, `home.css`; chỉnh màu/bo góc ở `accounts.css`, `kpi.css`, `reports.css`, `schedule.css`, `team.css`, `ts24.css`.
- Component: `components/shell/` (`AppShell`, `Sidebar` → `Rail`, `TopBar`, bỏ `Drawer`, thêm `SubDock`, `CommandPalette`), `nav.ts` (nhóm mục + tab con), `ConfirmDialog`, `FormDialog`, `ThemeMenu`, `features/profile/UserMenu`, `features/ts24/Ts24Tabs` (chuyển vào dock), `features/home/StatCardView`, `features/auth` (form đăng nhập), toast cho `notice`.
- Font Inter qua `next/font/google` (subset `latin`, `vietnamese`).
- Không đổi: API, `packages/*`, `lib/api-client*`, logic hook.

## 10. Kiểm thử

- Test hành vi hiện có vẫn đạt; sửa test bám class/cấu trúc cũ (Sidebar, Drawer, TopBar) theo cấu trúc mới.
- Test mới: rail/dock đánh dấu `aria-current` đúng theo đường dẫn và vai trò; dock ẩn khi mục không có tab con; Ctrl+K mở/đóng (Esc), lọc theo vai trò, Enter đi tới trang; toast đóng bằng ×.
- Chụp: web 1440, 375 (sáng và tối) cho Trang chủ, Báo cáo KPI, TS24 ảnh, Lịch, Tài khoản, hộp xác nhận, đăng nhập; Tauri ghi rõ nếu chưa chạy được.
- `pnpm turbo lint typecheck test`, `pnpm depcruise` sạch; review cả nhánh bằng subagent.

## 11. Ngoài phạm vi

Thông báo/chuông, trợ lý AI trong ô Ctrl+K, biểu đồ mới, đổi số liệu trang chủ, sửa app Tauri.

## 12. Chia mốc (đề xuất)

- **13a** Nền: token, ảnh nền, font, rail, AppBar, dock tab con, panel, toast, dialog, menu, nút, Ctrl+K, đăng nhập, chuyển động.
- **13b** Trang: Trang chủ, KPI (3 trang), Team, Báo cáo, Lịch, Tài khoản, TS24 (5 trang) chỉnh theo token và component mới, bản tối, 375px.

## Direction contract

- **THESIS:** Bàn làm việc kính mờ ấm trên ảnh nội thất thật: dữ liệu nổi trên kính, điều hướng là các viên pill khói nổi quanh panel; từ chối kiểu admin sidebar xanh đậm + nền trắng phẳng.
- **OWN-WORLD:** Kính khói `rgba(98,90,82,.55)` cho chrome, kính trắng 14–42% cho nội dung, viền trắng 55% 1.25px, nút đen tuyền pill, chỉ báo trắng tròn có bóng, nhấn teal `#14917f`, vòng focus cam. Bo góc lớn 42/22, chữ Inter 500 khít.
- **STORY:** Người dùng mở app thấy lời chào và số KPI kỳ này trên kính, đổi mục bằng rail, đổi trang con bằng dock, gõ Ctrl+K để tới trang bất kỳ, mọi thao tác ghi đều qua hộp kính xác nhận.
- **FIRST VIEWPORT:** AppBar pill trên cùng; rail trái chồng mép panel; panel kính chiếm hết phần còn lại với H1 44px lời chào, 3 cột card số liệu; dock tab con nổi giữa đáy; hành động chính là nút đen trong card.
- **FORM:** pinned theo mẫu. seed: none (pinned) "web của dự án giống nhất mẫu trên browser đã mở".
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
