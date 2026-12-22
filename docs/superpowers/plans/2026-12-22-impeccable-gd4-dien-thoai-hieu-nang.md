# GĐ 4: điện thoại, bàn phím, hiệu năng, desktop. Kế hoạch thực thi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Trạng thái:** người dùng đã duyệt mẫu và plan 2026-12-22.

**Goal:** Sửa L25, L31, L32, L33 của kết quả đo GĐ 1; `/kpi` gõ không trễ ở 1000 dòng; kiểm app Tauri.

**Architecture:** Chỉ sửa `apps/web`. Không migration, không đổi API, không đổi quyền, không thêm thư viện.

**Spec:** `docs/superpowers/specs/2026-12-22-impeccable-gd1-ket-qua.md` (mã L). Mẫu trước/sau (trang thật, tiêm CSS đề xuất): `docs/superpowers/specs/gd4-shots/mau-{schedule,team,kpi,kpi-mine}-375.webp`.

## Số đo trước khi sửa (2026-12-22)

Bản production local, DB seed, Chrome headless, máy i9-11900H; CPU giả lập chậm 4 lần. "Không GPU" = `--disable-gpu`, ca xấu nhất. Đây là giả lập, **chưa đo trên máy văn phòng thật**.

| Việc đo | Có GPU | Không GPU | Không GPU, tắt kính mờ |
|---|---|---|---|
| Cuộn `/schedule`, 21 người (nhân bản từ seed), p95 mỗi khung | 10 ms | 33 ms | 17 ms |
| Cuộn `/team`, mở chi tiết một người, p95 | 10 ms | 33 ms | 17 ms |
| Cuộn `/kpi`, 300 dòng nháp, p95 | 10 ms | 50 ms | 17 ms |
| Bấm một ô lịch, 21 người | 120 ms | 120 ms | |
| Gõ một chữ ở `/kpi`, 300 dòng, p50 / p95 | 96 / 152 ms | 128 / 176 ms | |
| Gõ một chữ ở `/kpi`, **1000 dòng**, p50 / p95 | **224 / 368 ms** | chưa đo | |

**Kết luận:** có GPU thì cuộn mượt, nên **giữ nguyên kính mờ**. Chỗ duy nhất vượt ngưỡng 200 ms là gõ ở `/kpi` khi nháp gần tối đa: mỗi chữ render lại mọi dòng.

| Lỗi ở 375px | Đo được |
|---|---|
| Vùng chạm dưới 44px | ô lịch 69×17 (dưới cả mức AA 24px), "Xem từng người" cao 21, mũi sắp xếp 24, nút khung ngày lễ 30, chip và nút chữ 32, ô nhập 36–40, tab con 40 |
| Focus bị rail che (Tab từ đầu trang) | `/team` 16/41, `/kpi` 8/28, `/reports` 2/30, `/accounts` 2/15; vài ô bị che kín |
| `/schedule` | hơn 200 lần Tab để qua bảng |
| `/kpi/mine` ở 320px | tràn ngang 31px, do bảng tổng `.sum-table` |

## Số đo sau khi sửa (2026-12-22)

Cùng máy, cùng cách đo, bản production local. Mỗi ô là một lần đo, chỗ nào đo lại thì ghi đủ các lần.

| Việc đo | Có GPU | Không GPU | Không GPU, tắt kính mờ |
|---|---|---|---|
| Cuộn `/schedule`, 21 người, p95 mỗi khung | 10 ms | 50 ms; đo lại 33 ms | 17 ms |
| Cuộn `/team`, mở chi tiết một người, p95 | 10 ms | 50 / 33 / 50 ms | 17 ms |
| Cuộn `/kpi`, 300 dòng nháp, p95 | 10 ms | 50 ms; đo lại 50 / 50 ms | 50 ms; đo lại 17 / 17 ms |
| Bấm một ô lịch, 21 người, p50 / p95 | 104 / 128 ms | 128 / 144 ms; đo lại 136 / 168 ms | |
| Gõ một chữ ở `/kpi`, 300 dòng, p50 / p95 | 64 / 144 ms | 96 / 160 ms; đo lại 80 / 120 và 80 / 104 ms | |
| Gõ một chữ ở `/kpi`, **1000 dòng**, p50 / p95 | **104–136 / 128–176 ms** ở 6 trong 7 lần, một lần 128 / 216 ms | 160 / 304 ms (trước chưa đo) | |

- **Gõ 1000 dòng:** có GPU thì p95 dưới 200 ms ở 6 trong 7 lần. Không GPU thì **vẫn trên ngưỡng** (304 ms). Phần còn lại mỗi phím là trình duyệt dàn trang và vẽ (khoảng 97 ms), JavaScript chỉ khoảng 10 ms.
- **Cuộn không GPU** dao động giữa 33 và 50 ms từng lần đo, nên không kết luận được là chậm hơn hay bằng trước. Có GPU thì không đổi.
- Chưa đo trên máy văn phòng thật và điện thoại thật.

| Lỗi ở 375px | Trước | Sau |
|---|---|---|
| Vùng chạm dưới 44px, 11 trang | ô lịch 69×17, nút và chip 21–40 | còn: nút sắp xếp rộng 41 và 27 (vùng bấm nới bằng `::after`), "Khôi phục" cao 24 và liên kết "Sửa template" (nằm trong câu), ô đánh dấu ở `/ts24/close` (nhãn bao ngoài cao 44) |
| Focus bị rail che | `/team` 16/41, `/kpi` 8/28, `/reports` 2/30, `/accounts` 2/15 | 0 ở cả 11 trang |
| Tab qua bảng `/schedule` | hơn 200 lần | bảng là một điểm Tab, đi trong bảng bằng phím mũi tên |
| Tràn ngang ở 320px | `/kpi/mine` 31px | 0 ở cả 11 trang |

**1440px bằng chuột:** so từng pixel ảnh trước/sau, `/kpi` và `/team` giống hệt (sáng, tối). `/reports` chỉ khác khung cảnh báo đối soát. `/schedule` khác dòng chú giải phím mũi tên (Task 3), khung bảng dài thêm một dòng chữ.

**Tauri (`tauri dev`, WebView2 159):** `detect --cdp` ở `/kpi`, `/team`, `/schedule`, `/ts24/ticket` cho cùng một kết quả: `dark-glow` (quầng sáng `span.orb`), `overused-font` (Inter) và 2 gợi ý `bounce-easing`, đều có từ trước nhánh này. Phím mũi tên, Home, End, Enter ở lịch chạy đúng. Sửa của `f28a61c` đã xem lại: chú thích cách khung 12px, khung ngày lễ vẫn mở khi đổi tháng, 0/8 lối tắt trang chủ bị cắt chữ.

**Review cả nhánh:** không có Critical, Important. Đã sửa bằng test trước: dấu "!" của ô lệch 40 giờ chặn cú bấm; cột nút hẹp hơn nút 44px ở máy tính bảng (`/kpi`, `/accounts`); nút đóng hộp thoại, nút đóng thông báo, mục menu và nút mở rộng nội dung email chưa đủ 44px. Giữ nguyên, đã ghi vào spec lịch: hàng quân số và cột tổng nằm ngoài đường đi phím mũi tên.

## Global Constraints

- Nhánh `fix/ui-mobile-hieu-nang`, một PR vào `main`. Mỗi task một commit, message như ghi. Test viết trước, chạy thấy fail rồi mới code.
- Đọc `apps/web/DESIGN.md` và `reference/craft-floor.md` của impeccable trước khi sửa giao diện.
- Ở 1440px bằng chuột, giao diện không đổi, trừ khung cảnh báo đối soát (Task 5). Không đổi kính, không đổi cỡ chữ.
- Chỉ thử ghi trên DB local. Màn TS24 phải giả API `/api/v1/ts24/*` vì `.env.local` trỏ hệ thống thật.
- Lệnh test một file: `pnpm --filter @ts24-htkh/web exec vitest run <đường dẫn từ apps/web>`.

---

### Task 1: Vùng chạm 44px (L32)

**Files:** Modify `app/{controls,globals,shell,kpi,team,reports,schedule,ts24}.css`, `apps/web/DESIGN.md`. Create `apps/web/src/app/touch-target.css.test.ts`.

- [x] Test đọc CSS: các selector dưới đây có `min-height: 44px` trong `@media (max-width: 767px), (pointer: coarse)`.
- [x] Code trong từng file CSS của selector: `.chip`, `.sch-chip`, `.text-btn`, `.icon-btn` (đủ 44×44), `.kin`, `.pick select`, `.nf input`, ô nhập và ô chọn TS24, `.dock a`, `.ask`, `.hol-card .btn`, `summary` của `.fu-card`/`.trend-data`/`details.items`, nút sắp xếp và nút tên trong bảng thành viên. `.ts24-f` đổi hàng giữa 36px thành 44px. Điều kiện `pointer: coarse` để điện thoại xoay ngang cũng được.
- [x] Ngoại lệ: nút chữ nằm trong câu (`.ts24-f-st .text-btn`) tối thiểu 24px; mục cảnh báo lịch dùng đệm dọc để không dính nhau.
- [x] Ô lịch: chuyển đệm từ `td` vào `button` để nút lấp kín ô ở mọi cỡ (`td:has(> button) { padding: 0 }`), viền hover và focus vẽ vào trong. Màn chạm thì cao 44px, chỉ ở bản đang sửa; bản chỉ xem giữ độ cao cũ.
- [x] Commit `fix(web): vùng chạm 44px trên điện thoại`

### Task 2: Ô đang focus không bị che, hết tràn ở 320px (L31, L33)

**Files:** Modify `app/{globals,schedule,kpi}.css`; Test trong `touch-target.css.test.ts`.

- [x] Test: `html` có `scroll-padding-bottom`; `.sch-wrap` dưới 768px có `scroll-padding-left` lớn hơn cột tên (130px).
- [x] Code: `html { scroll-padding-bottom: 92px }` ở mọi cỡ, vì ở 1440 dock cũng cố định ở đáy. Sửa `.sum-table` cho vừa 320px mà không cắt số tiền.
- [x] Đo lại bằng trình duyệt: Tab hết `/team`, `/kpi`, `/reports`, `/accounts`, `/schedule` ở 375px, không phần tử nào có mép dưới nằm dưới mép trên của rail (trừ phần tử cao hơn vùng nhìn); 11 trang ở 320px không tràn ngang.
- [x] Commit `fix(web): thanh điều hướng đáy không che ô đang focus`

### Task 3: Phím mũi tên trong bảng lịch (L25)

**Files:** Create `features/schedule/useCellGrid.ts`; Modify `features/schedule/ScheduleTable.tsx`; Test `ScheduleScreen.edit.test.tsx`.

- [x] Test (bản đang sửa): bảng có `role="grid"`; đúng một ô có `tabIndex=0`; ←→↑↓ sang ô kề, qua ranh giới tuần và bỏ qua dòng tên team; tới mép thì đứng yên; Home/End về đầu/cuối hàng; Ctrl+Home/Ctrl+End về ô đầu/cuối bảng; ô Nghỉ lễ đi tới được nhưng không bấm được; Enter và Space đổi ô, focus ở lại; bấm chuột hoặc bấm cảnh báo thì ô đó thành điểm Tab.
- [x] Test: đổi tháng, đổi ngày lễ, cập nhật nhân sự làm mất ô đang là điểm Tab thì vẫn còn đúng một ô có `tabIndex=0`. Bản chỉ xem vẫn là bảng thường, không `role="grid"`.
- [x] Code: đổi `tabIndex` trực tiếp trên phần tử khi focus chuyển, không qua state, để giữ phím mũi tên không render lại cả bảng.
- [x] Thêm "Phím mũi tên để di chuyển, Enter để đổi ca" vào chú giải khi đang sửa; ẩn trên màn chạm.
- [x] Commit `feat(web): di chuyển trong bảng lịch bằng phím mũi tên`

### Task 4: Gõ KPI không trễ khi nhiều dòng

**Files:** Modify `features/kpi/{EntryRow,KpiEntryScreen,useKpiDraft}.tsx|ts`; Test `KpiEntryScreen.test.tsx`.

- [x] Test: 3 dòng, gõ ở dòng 2 thì dòng 1 và 3 không render lại.
- [x] Code: `EntryRow` bọc `memo`; hàm truyền xuống ổn định và nhận `rowId`. Giữ nguyên: Enter, nhân bản, xóa có hỏi, focus sau khi thêm/xóa, nháp ghi sau mỗi lần sửa.
- [x] Đo lại cùng cách ở 1000 dòng: p95 dưới 200 ms. Không đạt thì báo số đo và dừng hỏi, không tự thêm danh sách ảo.
- [x] Commit `perf(web): gõ một dòng KPI không render lại các dòng khác`

### Task 5: Cảnh báo đối soát dùng màu hổ phách

Việc còn lại của GĐ 3 (L27): `.rc-warn` là cảnh báo nghiệp vụ nhưng đang dùng màu đỏ của lỗi hệ thống.

**Files:** Modify `app/reports.css`, `app/reports.css.test.ts`, `apps/web/DESIGN.md`.

- [x] Test: `.rc-warn` dùng `--amber`/`--amber-bg`. Code, bỏ ngoại lệ trong `DESIGN.md`.
- [x] Commit `fix(web): cảnh báo đối soát dùng màu cảnh báo`

### Task 6: Kiểm toàn bộ, desktop và tài liệu

- [x] `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm turbo build --filter=@ts24-htkh/web`; sạch.
- [x] Đo lại đủ hai bảng ở trên bằng cùng cách, ghi cột "sau" vào file này.
- [x] `tauri dev` với cổng gỡ lỗi WebView2: `detect --cdp` ở `/kpi`, `/team`, `/schedule`, `/ts24/ticket`; thử phím mũi tên ở lịch; xem lại các sửa của `f28a61c` (chưa xem trong Tauri ở GĐ 3).
- [x] Chụp 11 trang ở 375 (sáng, tối) và 4 trang chính ở 1440, trước và sau, vào `docs/superpowers/specs/gd4-shots/`.
- [x] Cập nhật `DESIGN.md`, `docs/architecture.md`, `docs/specs/lich-lam-viec.md`, kết quả GĐ 4 trong lộ trình. Chạy `graphify update .`.
- [x] Subagent review cả nhánh so với `main`; sửa Critical/Important bằng test trước.
- [x] Commit `docs(web): kết quả GĐ 4`; dừng, chờ người dùng duyệt ảnh trước khi mở PR.

## Người dùng cần tự kiểm

Điện thoại thật (iPhone, Android): chạm, cuộn bảng lịch, bàn phím ảo. Máy văn phòng yếu nhất: cuộn `/schedule` và `/kpi`.

## Không làm ở GĐ 4

- Giảm kính mờ: số đo có GPU không cho thấy chậm. Máy nào không có GPU thì bật "Giảm hiệu ứng trong suốt" của Windows, app đã hỗ trợ.
- Ô nhập 15px có thể làm iPhone tự phóng to khi chạm vào; chưa kiểm được vì không có máy thật. Thấy xảy ra thì nâng lên 17px (`--fs-lead`).
- In `/schedule` từ trình duyệt bị cắt cột từ tuần 4: bản in đủ là file Excel.
- L34, phần Trưởng phòng mở vào team đầu của L35, L36.
