# Impeccable: tính năng và lộ trình áp dụng cho TS24-HTKH

Ngày: 2026-12-22. Bản plugin: impeccable 4.13.16 (cài mức user). Trạng thái: **xong GĐ 0–5**, người dùng nghiệm thu ngày 2026-12-23, tag `v1.2.0`.

## 1. Kết luận

- Dự án đã dùng impeccable từ Mốc 8: có `apps/web/PRODUCT.md`, `apps/web/DESIGN.md`, hook quét tự động, cấu hình bỏ qua lỗi. Không cần chạy lại `init`.
- Chưa từng chạy `critique` (công cụ báo `critique.latest: null`). Đây là phần có giá trị nhất còn thiếu.
- App là loại **Operate** (công cụ làm việc hằng ngày). Ưu tiên lệnh giúp rõ, nhanh, chịu lỗi tốt. Không dùng lệnh làm giao diện nổi bật hơn.
- Đề xuất 6 giai đoạn (0 đến 5). Giai đoạn 1 chỉ đo; kết quả đo quyết định phạm vi giai đoạn 2 đến 4.

## 2. Toàn bộ tính năng

### 2.1. 24 lệnh `/impeccable <lệnh> [đối tượng]`

| Nhóm | Lệnh | Việc làm | Với TS24-HTKH |
|---|---|---|---|
| Dựng | `init` | Phỏng vấn, viết `PRODUCT.md` | Đã có; chỉ cập nhật câu cũ (GĐ 0) |
| | `document` | Sinh `DESIGN.md` từ code | Đã có; làm mới file phụ `design.json` (GĐ 0) |
| | `shape` | Phỏng vấn, chốt brief UX trước khi code | Dùng cho mỗi màn hình mới |
| | `extract` | Gom token, component lặp lại | GĐ 3 |
| | `craft` | Tên cũ, đã ngừng dùng | Không dùng |
| Đánh giá | `critique` | Chấm UX theo 10 nguyên tắc Nielsen (thang 40), thử theo vai người dùng; 2 subagent độc lập | GĐ 1, GĐ 5 |
| | `audit` | Chấm kỹ thuật (thang 20): tiếp cận, hiệu năng, theme, responsive, độ nhất quán; chỉ báo cáo | GĐ 1, GĐ 5 |
| Tinh chỉnh | `polish` | Lượt hoàn thiện cuối, lấy lỗi từ `critique` | GĐ 5 |
| | `harden` | Trạng thái lỗi, dữ liệu dài, mất mạng, ca biên | GĐ 2 |
| | `onboard` | Lần dùng đầu, trạng thái trống | GĐ 2, chỉ phần trạng thái trống |
| | `distill` | Bỏ bớt phần thừa | Chỉ khi GĐ 1 chỉ ra màn hình quá tải |
| | `quieter` | Giảm độ gắt | Chỉ khi GĐ 1 chỉ ra |
| | `bolder` | Tăng độ nổi bật | Không dùng: ngược nguyên tắc "nhanh và rõ hơn trang trí" |
| Nâng cao | `typeset` | Cỡ chữ, thứ bậc chữ | GĐ 3 |
| | `layout` | Khoảng cách, nhịp, thứ bậc | GĐ 3 |
| | `animate` | Chuyển động có mục đích | Không dùng: đã có hệ chuyển động ở `motion.css` |
| | `colorize` | Thêm màu | Không dùng: bảng màu đã duyệt ở Mốc 13 |
| | `delight` | Chi tiết gây thích thú | Không dùng |
| | `overdrive` | Hiệu ứng kỹ thuật cao (shader, 60fps) | Không dùng |
| Sửa | `clarify` | Nhãn, thông báo lỗi, chữ hướng dẫn | GĐ 2 |
| | `adapt` | Thích ứng cỡ màn hình, cảm ứng | GĐ 4 |
| | `optimize` | Đo rồi sửa hiệu năng giao diện | GĐ 4 |
| Lặp | `live` | Chọn phần tử trên trình duyệt, sinh biến thể tại chỗ | Dùng khi cần chọn mẫu; chỉ chạy web local |
| | `generate` | Sinh N biến thể cho phần tử được nêu tên | Như trên |

### 2.2. Tiện ích

| Tiện ích | Việc làm |
|---|---|
| `/impeccable` (không tham số) | Đọc trạng thái dự án, gợi ý 2–3 lệnh nên chạy, không tự chạy |
| `/impeccable hooks` | `status`, `on`, `off`, `ignore-value`, `ignore-rule`, `ignore-file`, `reset` |
| `/impeccable doctor` | Tìm chỗ tài liệu thiết kế lệch với code |
| `pin`, `unpin` | Tạo hoặc xóa lối tắt cho một lệnh |

CLI trong plugin (`skills/impeccable/scripts/impeccable`):

- `detect`: bộ quét 63 luật, trên file, thư mục, URL đã render (`--viewport`), hoặc app WebView2 đang chạy (`--cdp`). Xuất JSON, SARIF, chú thích GitHub.
- `shot`: chụp trang. `measure align`: đo thẳng hàng.
- `design-lookup`, `design-compact`: tra và rút gọn `DESIGN.md`.
- `ignores`, `telemetry`, `status`, `update`, `check`: quản trị.

### 2.3. Tự động và agent

- **Hook** (đang bật): sau mỗi lần sửa file giao diện thì quét lỗi cơ học; khi kết thúc lượt thì quét sâu. Chỉ nhắc, không chặn ghi.
- **5 agent**: `finish-reviewer` (soát bản hoàn thiện), `documenter` (ghi `DESIGN.md`), `motion-reviewer` (soát chuyển động), `asset-producer` (tạo ảnh), `manual-edit-applier` (áp sửa chữ từ `live`).
- **4 chế độ**: Persuade, Operate, Read, Experience.
- Có hướng dẫn riêng cho iOS và Android; dự án không dùng.

### 2.4. Quyền riêng tư

- Hook và CLI chạy không sandbox, có quyền mạng.
- Hiện chưa đăng nhập tài khoản impeccable và telemetry chưa bật. Khi đã đăng nhập, báo cáo `critique`/`audit` có thể được lưu lên dịch vụ của họ. **Đề xuất không đăng nhập** và đặt `telemetry off`.

## 3. Hiện trạng đo được (2026-12-22)

Nguồn: `detect` trên `apps/web/src`, `apps/desktop/src` và trang đăng nhập production (1440 và 375); `doctor`; đọc mã. Các trang sau đăng nhập **chưa** được quét ở dạng render.

| Phát hiện | Số liệu | Nhận định |
|---|---|---|
| Lỗi chính `side-tab` (viền trái 3px) | 5: `globals.css:158,245`, `reports.css:31`, `ts24.css:25,32` | Kiểu cảnh báo đã ghi trong `DESIGN.md`; ghi ngoại lệ |
| `dark-glow` ở desktop | 2: `offline.html`, `updating.html` | Theo nút Đăng nhập; mẫu `2026-12-16-desktop-khoi-dong-mockup.html` đã có ngoại lệ, hai file thật thì chưa |
| Bo góc ngoài thang | 56 chỗ, 12 giá trị | 38 chỗ là 8/12/16/22px: có trong phần chữ của `DESIGN.md`, thiếu ở frontmatter. Còn 18 chỗ lệch thật (3, 4, 6, 7, 10, 21, 28, 30px) |
| Cỡ chữ ngoài thang | 46 chỗ, 14 giá trị | 20 chỗ là 12/17px, đã có trong phần chữ. Còn 26 chỗ (11, 11.5, 16, 18–32px) |
| Màu ngoài bảng | 32 chỗ, 21 ở `login.css` | Trang đăng nhập có bảng màu riêng đã duyệt; cần khai báo |
| `bounce-easing` | 6 | Token `--spring` đã duyệt; ghi ngoại lệ |
| Chữ gợi ý ô đăng nhập | 3.8–4.0:1, cần 4.5:1 | **Lỗi thật**, trái cam kết WCAG AA trong `PRODUCT.md` |
| Tải dữ liệu lỗi | Chỉ `AppShell` và `OdooSelect` có nút "Thử lại" | **Thiếu thật** ở KPI của tôi, team, báo cáo, lịch, tài khoản |
| Chữ 11–11.5px | 5 chỗ (nhãn, bảng lịch, biểu đồ, avatar) | Cần xem trên màn hình thật ở GĐ 1 |
| `DESIGN.md` | Đường dẫn `components/shell/nav.ts` thiếu `src/`; frontmatter ghi nút đỏ dùng `red`, code dùng `--red-strong`; `design.json` cũ hơn `DESIGN.md` | Sửa ở GĐ 0 |
| `PRODUCT.md` | Còn ghi "thay thế dần hệ thống cũ" và "DB staging" | Đã sai từ 2026-12-17; sửa ở GĐ 0 |

## 4. Lộ trình

Quy tắc chung: mỗi giai đoạn một session, một nhánh, một PR; dừng chờ duyệt ở cuối mỗi giai đoạn. Chạy lệnh impeccable với thư mục làm việc `apps/web`. Kiểm tra bằng local và dữ liệu seed, không ghi trên Preview hay production. Bắt đầu sau khi nhánh `fix/audit-actions-excel-ticket-name` đã merge.

### Giai đoạn 0: Dọn nền

- **Mục tiêu:** bộ quét chỉ còn báo lỗi thật. Không đổi giao diện.
- **Lệnh:** `/impeccable doctor`, `/impeccable document` (chỉ làm mới `design.json`), `/impeccable hooks ignore-value ...`, `telemetry off`.
- **Việc:** sửa các dòng sai trong `PRODUCT.md`, `DESIGN.md`; thêm vào frontmatter bo góc 8/12/16/22px, cỡ chữ 12/17px và màu trang đăng nhập; ghi ngoại lệ hẹp cho `side-tab`, `--spring`, `dark-glow`.
- **Xong khi:** `detect` không còn lỗi chính; cảnh báo còn lại đều là lệch thật; `doctor` chỉ còn mục độ dài `DESIGN.md`.
- **Nhánh:** `chore/impeccable-nen`.
- **Kết quả (2026-12-22):** `detect` từ 147 mục còn 57, không còn lỗi chính: 24 cỡ chữ, 18 bo góc, 15 màu (GĐ 3 xử lý). `doctor` chỉ còn mục độ dài `DESIGN.md`. Telemetry đã tắt. Ngoại lệ và `design.json` nằm trong `.impeccable/` (gitignore), chỉ có trên máy đang dùng. Câu "DB staging" ở `PRODUCT.md` do nhánh `fix/audit-muc-nho` sửa.

### Giai đoạn 1: Đo, không sửa

- **Mục tiêu:** có điểm gốc và danh sách lỗi xếp hạng P0–P3.
- **Lệnh:** `/impeccable audit apps/web`, rồi `/impeccable critique` cho từng màn hình:

| Màn hình | Vai thử | Lý do chọn |
|---|---|---|
| `/kpi` | Nhân viên | Nhập liệu hằng ngày, nhiều dòng |
| `/ts24/ticket` | Nhân viên | Chạy theo lô, tạo ticket thật trên TS24 |
| `/schedule` | Trưởng phòng | Bảng dày nhất, có sửa và công bố |
| `/team` | Phó phòng | Theo dõi số liệu nhiều tầng |

- **Lưu ý:** mỗi lần `critique` dùng 2 subagent. Không bấm tạo ticket hay gửi email thật khi thử.
- **Xong khi:** có 1 điểm `audit` (/20), 4 điểm `critique` (/40), một danh sách lỗi gộp; người dùng chọn lỗi cần sửa.
- **Nhánh:** không cần, trừ khi lưu báo cáo vào `docs/`.
- **Kết quả (2026-12-22):** `audit` 13/20; `/kpi` 24, `/ts24/ticket` 23, `/schedule` 24, `/team` 24 (/40). P0 0, P1 11, P2 21, P3 4. Chi tiết: `docs/superpowers/specs/2026-12-22-impeccable-gd1-ket-qua.md`. Người dùng chọn sửa P1 và P2 của GĐ 2, plan: `docs/superpowers/plans/2026-12-22-impeccable-gd2-chiu-loi.md`.

### Giai đoạn 2: Chịu lỗi và câu chữ

- **Lệnh:** `/impeccable harden`, `/impeccable clarify`, `/impeccable onboard` (chỉ trạng thái trống).
- **Việc đã biết:** thêm "Thử lại" khi tải lỗi ở các màn hình nêu ở mục 3, dùng lại mẫu của `AppShell`; nâng tương phản chữ gợi ý ô đăng nhập lên ≥ 4.5:1; sửa P0, P1 từ GĐ 1.
- **Xong khi:** mỗi trạng thái lỗi có test (viết trước); câu chữ khớp `docs/GLOSSARY.md`; ảnh 1440 và 375 được duyệt.
- **Nhánh:** `fix/ui-chiu-loi`.
- **Kết quả (2026-12-22):** xong Task 1–10 của plan GĐ 2 (P1 và P2 trong phạm vi). L8, L11, L26–L28 chuyển GĐ 3; L25, L31, L32 chuyển GĐ 4. `detect` 57, không tăng, không có lỗi chính. Ảnh: `docs/superpowers/specs/gd2-shots/`. Chưa chấm lại điểm `audit`/`critique`.

### Giai đoạn 3: Đồng bộ hệ thiết kế

- **Lệnh:** `/impeccable extract`, `/impeccable typeset`, `/impeccable layout`.
- **Việc:** đưa bo góc và cỡ chữ thành token CSS; gộp 18 chỗ bo góc và 26 chỗ cỡ chữ lệch vào thang gần nhất, hoặc ghi rõ ngoại lệ; xem lại chữ 11px.
- **Xong khi:** không còn cảnh báo `design-system-radius`, `design-system-font-size` ngoài ngoại lệ; so ảnh trước/sau cho 13 trang, sáng/tối; người dùng duyệt.
- **Rủi ro:** thay đổi nhỏ nhưng chạm nhiều trang. Không đổi alpha kính (The Alpha Budget Rule).
- **Nhánh:** `chore/ui-token`.
- **Kết quả (2026-12-22):** xong Task 1–7 của plan GĐ 3 (L8, L11, L26–L28). `detect` từ 57 mục còn 1 (chữ 10px ở `team.css`, ngoại lệ đã ghi). Ảnh trước/sau 13 trang và 4 trạng thái: `docs/superpowers/specs/gd3-shots/`. Đã xem `/team`, `/schedule` trong `tauri dev`. Chưa chấm lại điểm `audit`/`critique`; chưa thử trên điện thoại thật.

### Giai đoạn 4: Điện thoại, hiệu năng, desktop

- **Lệnh:** `/impeccable adapt`, `/impeccable optimize`, `detect --cdp` cho app Tauri (WebView2).
- **Việc:** kiểm vùng chạm ở 375px (chip, nút phụ đang cao 30–36px; mức tối thiểu AA là 24px, mức nên có là 44px); đo tốc độ khi cuộn bảng lịch và KPI nhiều dòng trên máy văn phòng, vì khung app dùng nhiều `backdrop-filter`. Chỉ sửa khi số đo cho thấy chậm.
- **Xong khi:** có số đo trước/sau; đã thử `tauri dev`; ảnh 375px được duyệt.
- **Nhánh:** `fix/ui-mobile-hieu-nang`.
- **Kết quả (2026-12-22):** xong Task 1–6 của plan GĐ 4. Vùng chạm 44px, focus không bị rail che, bảng lịch đi bằng phím mũi tên, 320px không tràn ngang. Gõ ở `/kpi` 1000 dòng, có GPU: p95 từ 368 ms xuống 128–176 ms (6 trong 7 lần đo, một lần 216 ms); không GPU còn 304 ms. Giữ nguyên kính mờ. Đã thử `tauri dev`. Ảnh trước/sau: `docs/superpowers/specs/gd4-shots/`. Chưa thử trên điện thoại và máy văn phòng thật.

### Giai đoạn 5: Hoàn thiện và giữ chất lượng

- **Lệnh:** `/impeccable polish` cho 4 màn hình, rồi chạy lại `critique` và `audit`.
- **Xong khi:** không còn P0, P1; điểm từng màn hình không thấp hơn GĐ 1, mục tiêu ≥ 28/40 và `audit` ≥ 14/20 (mức "Good" của impeccable).
- **Quy trình về sau:** màn hình mới chạy `shape` → duyệt mẫu → code → `critique` → `polish`. Hook giữ nguyên.
- **Chưa đề xuất:** đưa `detect` vào CI. Hook đã bắt lỗi lúc sửa; thêm CI là thêm một công cụ phải ghim phiên bản.
- **Kết quả (2026-12-23):** xong Task 1–7 của plan GĐ 5 trên nhánh `fix/ui-polish`, người dùng đã duyệt giao diện, PR #73 đã merge. Chấm lại: `/kpi` 28, `/ts24/ticket` 30, `/schedule` 29, `/team` 30, `audit` 15/20; 2 P1 tìm thấy đã sửa và đo lại. Chi tiết: `docs/superpowers/specs/2026-12-22-impeccable-gd5-ket-qua.md` mục 6.
- **Nghiệm thu (2026-12-23):** đã gắn tag `v1.2.0`.
- **Bỏ hẳn, không làm (người dùng quyết định 2026-12-23):** tổng hợp "ai chưa gửi" toàn phòng và nút "Chép tên" ở `/team`; nút Lưu dính đáy ở 375px, Ctrl+S và hoàn tác từng ô ở `/schedule`.

## 5. Cần người dùng quyết

1. Duyệt lộ trình và bắt đầu GĐ 0, hoặc đổi thứ tự.
2. Bốn màn hình ở GĐ 1 đã đúng chỗ người dùng thấy vướng nhất chưa.
