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

## Global Constraints

- Nhánh `fix/ui-mobile-hieu-nang`, một PR vào `main`. Mỗi task một commit, message như ghi. Test viết trước, chạy thấy fail rồi mới code.
- Đọc `apps/web/DESIGN.md` và `reference/craft-floor.md` của impeccable trước khi sửa giao diện.
- Ở 1440px bằng chuột, giao diện không đổi, trừ khung cảnh báo đối soát (Task 5). Không đổi kính, không đổi cỡ chữ.
- Chỉ thử ghi trên DB local. Màn TS24 phải giả API `/api/v1/ts24/*` vì `.env.local` trỏ hệ thống thật.
- Lệnh test một file: `pnpm --filter @ts24-htkh/web exec vitest run <đường dẫn từ apps/web>`.

---

### Task 1: Vùng chạm 44px (L32)

**Files:** Modify `app/{controls,globals,shell,kpi,team,reports,schedule,ts24}.css`, `apps/web/DESIGN.md`. Create `apps/web/src/app/touch-target.css.test.ts`.

- [ ] Test đọc CSS: các selector dưới đây có `min-height: 44px` trong `@media (max-width: 767px), (pointer: coarse)`.
- [ ] Code trong từng file CSS của selector: `.chip`, `.sch-chip`, `.text-btn`, `.icon-btn` (đủ 44×44), `.kin`, `.pick select`, `.nf input`, ô nhập và ô chọn TS24, `.dock a`, `.ask`, `.hol-card .btn`, `summary` của `.fu-card`/`.trend-data`/`details.items`, nút sắp xếp và nút tên trong bảng thành viên. `.ts24-f` đổi hàng giữa 36px thành 44px. Điều kiện `pointer: coarse` để điện thoại xoay ngang cũng được.
- [ ] Ngoại lệ: nút chữ nằm trong câu (`.ts24-f-st .text-btn`) tối thiểu 24px; mục cảnh báo lịch dùng đệm dọc để không dính nhau.
- [ ] Ô lịch: chuyển đệm từ `td` vào `button` để nút lấp kín ô ở mọi cỡ (`td:has(> button) { padding: 0 }`), viền hover và focus vẽ vào trong. Màn chạm thì cao 44px, chỉ ở bản đang sửa; bản chỉ xem giữ độ cao cũ.
- [ ] Commit `fix(web): vùng chạm 44px trên điện thoại`

### Task 2: Ô đang focus không bị che, hết tràn ở 320px (L31, L33)

**Files:** Modify `app/{globals,schedule,kpi}.css`; Test trong `touch-target.css.test.ts`.

- [ ] Test: `html` có `scroll-padding-bottom`; `.sch-wrap` dưới 768px có `scroll-padding-left` lớn hơn cột tên (130px).
- [ ] Code: `html { scroll-padding-bottom: 92px }` ở mọi cỡ, vì ở 1440 dock cũng cố định ở đáy. Sửa `.sum-table` cho vừa 320px mà không cắt số tiền.
- [ ] Đo lại bằng trình duyệt: Tab hết `/team`, `/kpi`, `/reports`, `/accounts`, `/schedule` ở 375px, không phần tử nào có mép dưới nằm dưới mép trên của rail (trừ phần tử cao hơn vùng nhìn); 11 trang ở 320px không tràn ngang.
- [ ] Commit `fix(web): thanh điều hướng đáy không che ô đang focus`

### Task 3: Phím mũi tên trong bảng lịch (L25)

**Files:** Create `features/schedule/useCellGrid.ts`; Modify `features/schedule/ScheduleTable.tsx`; Test `ScheduleScreen.edit.test.tsx`.

- [ ] Test (bản đang sửa): bảng có `role="grid"`; đúng một ô có `tabIndex=0`; ←→↑↓ sang ô kề, qua ranh giới tuần và bỏ qua dòng tên team; tới mép thì đứng yên; Home/End về đầu/cuối hàng; Ctrl+Home/Ctrl+End về ô đầu/cuối bảng; ô Nghỉ lễ đi tới được nhưng không bấm được; Enter và Space đổi ô, focus ở lại; bấm chuột hoặc bấm cảnh báo thì ô đó thành điểm Tab.
- [ ] Test: đổi tháng, đổi ngày lễ, cập nhật nhân sự làm mất ô đang là điểm Tab thì vẫn còn đúng một ô có `tabIndex=0`. Bản chỉ xem vẫn là bảng thường, không `role="grid"`.
- [ ] Code: đổi `tabIndex` trực tiếp trên phần tử khi focus chuyển, không qua state, để giữ phím mũi tên không render lại cả bảng.
- [ ] Thêm "Phím mũi tên để di chuyển, Enter để đổi ca" vào chú giải khi đang sửa; ẩn trên màn chạm.
- [ ] Commit `feat(web): di chuyển trong bảng lịch bằng phím mũi tên`

### Task 4: Gõ KPI không trễ khi nhiều dòng

**Files:** Modify `features/kpi/{EntryRow,KpiEntryScreen,useKpiDraft}.tsx|ts`; Test `KpiEntryScreen.test.tsx`.

- [ ] Test: 3 dòng, gõ ở dòng 2 thì dòng 1 và 3 không render lại.
- [ ] Code: `EntryRow` bọc `memo`; hàm truyền xuống ổn định và nhận `rowId`. Giữ nguyên: Enter, nhân bản, xóa có hỏi, focus sau khi thêm/xóa, nháp ghi sau mỗi lần sửa.
- [ ] Đo lại cùng cách ở 1000 dòng: p95 dưới 200 ms. Không đạt thì báo số đo và dừng hỏi, không tự thêm danh sách ảo.
- [ ] Commit `perf(web): gõ một dòng KPI không render lại các dòng khác`

### Task 5: Cảnh báo đối soát dùng màu hổ phách

Việc còn lại của GĐ 3 (L27): `.rc-warn` là cảnh báo nghiệp vụ nhưng đang dùng màu đỏ của lỗi hệ thống.

**Files:** Modify `app/reports.css`, `app/reports.css.test.ts`, `apps/web/DESIGN.md`.

- [ ] Test: `.rc-warn` dùng `--amber`/`--amber-bg`. Code, bỏ ngoại lệ trong `DESIGN.md`.
- [ ] Commit `fix(web): cảnh báo đối soát dùng màu cảnh báo`

### Task 6: Kiểm toàn bộ, desktop và tài liệu

- [ ] `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm turbo build --filter=@ts24-htkh/web`; sạch.
- [ ] Đo lại đủ hai bảng ở trên bằng cùng cách, ghi cột "sau" vào file này.
- [ ] `tauri dev` với cổng gỡ lỗi WebView2: `detect --cdp` ở `/kpi`, `/team`, `/schedule`, `/ts24/ticket`; thử phím mũi tên ở lịch; xem lại các sửa của `f28a61c` (chưa xem trong Tauri ở GĐ 3).
- [ ] Chụp 11 trang ở 375 (sáng, tối) và 4 trang chính ở 1440, trước và sau, vào `docs/superpowers/specs/gd4-shots/`.
- [ ] Cập nhật `DESIGN.md`, `docs/architecture.md`, `docs/specs/lich-lam-viec.md`, kết quả GĐ 4 trong lộ trình. Chạy `graphify update .`.
- [ ] Subagent review cả nhánh so với `main`; sửa Critical/Important bằng test trước.
- [ ] Commit `docs(web): kết quả GĐ 4`; dừng, chờ người dùng duyệt ảnh trước khi mở PR.

## Người dùng cần tự kiểm

Điện thoại thật (iPhone, Android): chạm, cuộn bảng lịch, bàn phím ảo. Máy văn phòng yếu nhất: cuộn `/schedule` và `/kpi`.

## Không làm ở GĐ 4

- Giảm kính mờ: số đo có GPU không cho thấy chậm. Máy nào không có GPU thì bật "Giảm hiệu ứng trong suốt" của Windows, app đã hỗ trợ.
- Ô nhập 15px có thể làm iPhone tự phóng to khi chạm vào; chưa kiểm được vì không có máy thật. Thấy xảy ra thì nâng lên 17px (`--fs-lead`).
- In `/schedule` từ trình duyệt bị cắt cột từ tuần 4: bản in đủ là file Excel.
- L34, phần Trưởng phòng mở vào team đầu của L35, L36.
