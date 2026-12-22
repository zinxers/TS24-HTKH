# GĐ 2: chịu lỗi và câu chữ. Kế hoạch thực thi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sửa 9 lỗi P1 (L1–L7, L9, L10) và 15 lỗi P2 (L12–L24, L29, L30) của kết quả đo GĐ 1.

**Architecture:** Chỉ sửa lớp giao diện `apps/web`, trừ hai chỗ nhỏ: một hằng câu báo và trường `last8Days` ở `packages/shared`. Phần dùng chung làm trước (`LoadError`, `ConfirmDialog`), rồi từng màn. Không migration, không đổi API ghi, không đổi cách tính số liệu.

**Tech Stack:** Next.js, React, CSS thường, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-22-impeccable-gd1-ket-qua.md` (mã L) và mẫu `docs/superpowers/specs/2026-12-22-gd2-chiu-loi-mockup.html` (CSS mới nằm sau dòng `CSS MỚI đề xuất ở GĐ 2`; câu chữ lấy nguyên văn từ mẫu).

## Global Constraints

- Nhánh `fix/ui-chiu-loi`, một PR vào `main`. Mỗi task một commit, message như ghi. Test viết trước, chạy thấy fail rồi mới code.
- Đọc `apps/web/DESIGN.md` và `reference/craft-floor.md` của impeccable trước khi sửa giao diện.
- Chữ thường không dùng `--red`. Chỉ một màu cam: vòng focus `--focus`.
- Không bao giờ tự gửi lại lệnh tạo ticket. Không tạo ticket hay gửi email thật: `.env.local` trỏ `web.ts24.com.vn`, nên thử màn TS24 phải giả API `/api/v1/ts24/*`.
- Chỉ thử ghi trên DB local. Câu chữ tiếng Việt có dấu, khớp `docs/GLOSSARY.md`.
- Test cũ kiểm câu chữ hoặc hành vi mà task này đổi thì sửa trong cùng commit; không xóa test nào khác.
- Lệnh test một file: `pnpm --filter @ts24-htkh/web exec vitest run <đường dẫn từ apps/web>`.

## Review Focus

- Tab bị đóng hay tải lại giữa lúc gửi: dòng đang `run` phải thành "chưa rõ" ở lần mở sau, không thành "chờ" (Task 7).
- Bộ gõ tiếng Việt: Enter để chốt chữ (`isComposing`) không được thêm dòng (Task 4).
- `localStorage` hỏng hoặc đầy: màn hình vẫn chạy, chỉ mất phần nhớ (Task 7).
- Bấm "Thử lại" rồi đổi kỳ ngay: kết quả của lần gọi cũ không được ghi đè (Task 2).
- "Lưu nháp" rồi rời trang mà lưu lỗi (409): ở lại trang, giữ ô đã sửa, hiện lỗi (Task 8).

---

### Task 1: Tương phản và vòng focus (L3, L4)

**Files:** Modify `apps/web/src/app/{globals,controls,kpi,login}.css`; Test: create `apps/web/src/app/focus-contrast.css.test.ts` (đọc file CSS như `legacy-tokens.css.test.ts`).

- [ ] Test: `globals.css` không còn khối `.text-btn:focus-visible`; `controls.css` không còn `.icon-btn:focus-visible`; `kpi.css` có `.import-text::placeholder` dùng `var(--muted)` và `opacity: 1`; luật `.login-input input::placeholder` dùng `var(--l-muted)`.
- [ ] Chạy, thấy fail. Sửa CSS: xóa hai khối focus để luật chung `:focus-visible` (outline 2px `--focus`) có hiệu lực; đổi hai màu chữ gợi ý.
- [ ] Đo điểm ảnh trên trang thật, sáng và tối: chữ gợi ý và nút "Tải file mẫu" ≥ 4.5:1; vòng focus trên panel ≥ 3:1. Nút chữ chưa đạt thì cho `.page-actions .text-btn` màu `--ink` và gạch chân. Vòng focus chưa đạt thì **dừng, báo người dùng**, vì đổi `--focus` ảnh hưởng toàn app.
- [ ] Commit `fix(web): tương phản chữ gợi ý và vòng focus`

### Task 2: Nút "Thử lại" khi tải lỗi (L2)

**Files:** Create `apps/web/src/components/LoadError.tsx`, `LoadError.test.tsx`. Modify `app/globals.css` và: `components/shell/AppShell.tsx`; `features/accounts/AccountsScreen.tsx`; `features/kpi/{MyKpiScreen,RatesPanel}.tsx`; `features/reports/{ReportsScreen,ReconcilePanel}.tsx`; `features/schedule/{ScheduleScreen,HolidayPanel,YearPlanDialog}.tsx`; `features/team/{TeamKpiScreen,TeamTable,MemberPanel,FollowUpCard,TrendCard,DeptOverviewPanel}.tsx`; `features/ts24/{Ts24SettingsScreen,images/Ts24ImagesScreen,excel/Ts24TicketScreen,email/Ts24EmailScreen,close/Ts24CloseScreen,close/useCloseTickets}.tsx|ts`; `features/home/useHomeStats.ts` và nơi hiện lỗi của nó.

**Interfaces — Produces:** `LoadError({ message, onRetry }: { message: string; onRetry: () => void })`: `<div class="banner-error load-error">` gồm `<span role="alert">` và nút `text-btn` "Thử lại".

- [ ] Test `LoadError`: có `role="alert"` chứa message; bấm "Thử lại" gọi `onRetry` một lần.
- [ ] Mỗi màn hình trên thêm một test vào file test sẵn có (màn chưa có file test thì tạo): API lỗi lần đầu, bấm "Thử lại", dữ liệu hiện và `alert` biến mất. Thêm ở `TeamTable.test.tsx`: bấm "Thử lại" rồi đổi `range`, lần gọi cũ trả về sau thì không ghi đè số mới.
- [ ] Sửa: effect có cờ `stale` thì thêm `const [reloadKey, setReloadKey] = useState(0)` vào deps (mẫu có sẵn ở `ReportsScreen`), `onRetry` tăng khóa; màn có hàm `load`/`reload` thì gọi lại hàm đó sau khi xóa lỗi. Chỉ lỗi **tải** có nút; lỗi thao tác (lưu, xuất file) giữ `banner-error`.
- [ ] Commit `feat(web): nút Thử lại khi tải dữ liệu lỗi`

### Task 3: `ConfirmDialog` nhận nhãn nút Hủy, việc phụ, mô tả

**Files:** Modify `apps/web/src/components/{ConfirmDialog,useConfirmAction}.tsx`, `app/dialogs.css`; Test: hai file test tương ứng.

**Interfaces — Produces:** `ConfirmDialogProps.cancelLabel?: string` (mặc định `'Hủy'`), `highlight?: string` (đoạn `<p class="key">` trên message). `PendingAction` thêm `cancelLabel?`, `highlight?`, `alt?: { label: string; run: () => Promise<void> }`; bấm nút phụ chạy `alt.run` với cùng cách xử lý lỗi và 401 như `run`.

- [ ] Test: `cancelLabel="Ở lại"` hiện đúng và gọi `onCancel`; `highlight` hiện trước message; `<dialog>` có `aria-describedby` trỏ tới message; `alt.run` ném `ApiError` 409 thì `error` có message.
- [ ] Code, chạy test, commit `feat(web): ConfirmDialog có nhãn Ở lại, việc phụ và đoạn nhấn mạnh`

### Task 4: Nhập KPI nhanh và an toàn (L5, L6, L7)

**Files:** Modify `features/kpi/{KpiEntryScreen,EntryRow,useKpiDraft}.tsx|ts`, `app/kpi.css`; Test `KpiEntryScreen.test.tsx`, `useKpiDraft.test.ts`.

**Interfaces — Produces:** `useKpiDraft().addRow(): string` (rowId mới); `duplicateRow(rowId: string): string` chèn ngay dưới dòng gốc, giữ `kenh`, `phanLoai`, `noiDung`, `ticket: ''`. `rowFieldId(rowId: string, field: 'ticket' | 'kenh' | 'phanLoai' | 'noiDung'): string` export từ `EntryRow.tsx`, là `id` của ô.

- [ ] Test: bấm "+ Thêm dòng" thì focus ở `Ticket dòng 1`; Enter ở `Nội dung` dòng cuối thêm dòng 2 và focus `Ticket dòng 2`; Enter ở dòng giữa chỉ sang `Ticket` dòng dưới; Shift+Enter và Enter với `isComposing: true` không thêm dòng; đủ 1000 dòng thì Enter và Nhân bản không thêm; "Nhân bản dòng 1" tạo dòng 2 đúng nội dung, Ticket trống, có focus.
- [ ] Test xóa: dòng trống mất ngay, không hộp thoại; dòng có bất kỳ ô nào thì hỏi `Xóa dòng 1?`, Hủy giữ lại, "Xóa dòng" mới xóa; xóa xong focus sang Ticket của dòng kế, hết dòng thì về "+ Thêm dòng".
- [ ] Code. Cột `#` là `<td class="no" data-label="Dòng">`. Tiêu đề dính chỉ từ 1240px, dưới mức đó giữ cuộn ngang. Bảng có `aria-label="Dòng nháp KPI"`. Icon nhân bản là SVG trong mẫu.
- [ ] Commit `feat(web): nhập KPI bằng bàn phím, nhân bản dòng, hỏi trước khi xóa dòng`

### Task 5: Kiểm trước khi gửi, dẫn tới dòng lỗi, bảng trống (L19, L20, L21)

**Files:** Modify `features/kpi/{KpiEntryScreen,KpiImport,useKpiDraft}.tsx|ts`, `app/kpi.css`; Test `KpiEntryScreen.test.tsx`.

**Interfaces — Consumes:** `checkKpiRow` (`@ts24-htkh/shared`), `rowFieldId`, `highlight`. **Produces:** `useKpiDraft().markErrors(): KpiRowResult[]` gắn lỗi theo field cho mọi dòng sai, trả về các dòng sai.

- [ ] Test: 3 dòng đúng, 2 dòng sai (2 và 4): hộp `Gửi 3 dòng?` có `2 dòng chưa đủ thông tin sẽ ở lại để sửa: dòng 2, 4.` và API chỉ nhận 3 dòng đúng; mọi dòng sai: không mở hộp, không gọi API, focus vào ô sai đầu tiên; quá 10 dòng sai thì liệt kê 10 số rồi ` và n dòng khác`.
- [ ] Test: server trả lỗi một dòng thì banner nằm **trước** bảng, có nút `Tới dòng n` đưa focus vào ô sai; nhập Excel có dòng thiếu Kênh thì sau khi thêm, focus ở ô thiếu đầu tiên; 0 dòng hiện `Chưa có dòng nào` và không có "Xóa toàn bộ nháp".
- [ ] Code: "Xóa toàn bộ nháp" thành `text-btn` cạnh nút Gửi như mẫu, vẫn hỏi xác nhận. Server vẫn kiểm như cũ.
- [ ] Commit `feat(web): kiểm dòng KPI trước khi gửi và dẫn tới dòng cần sửa`

### Task 6: Lô TS24 nói đúng tình trạng (L1, L13, L15, L16, L17, L18)

**Files:** Create `features/ts24/BatchNotice.tsx`, `BatchNotice.test.tsx`. Modify `packages/shared/src/ts24/ticket.ts`, `packages/core/src/errors.ts`, `features/ts24/images/{ticket-batch.ts,Ts24ImagesScreen.tsx}`, `features/ts24/excel/{excel-status.ts,useExcelBatch.ts,ExcelTable.tsx,ExcelDialogs.tsx,Ts24TicketScreen.tsx}`, `features/ts24/email/{Ts24EmailScreen,EmailDialogs}.tsx`, `features/ts24/Ts24LoginDialog.tsx`, `app/ts24.css`; Test các file sẵn có.

**Interfaces — Produces:** `TS24_CREATE_UNSURE_MSG` = `'Không rõ ticket đã được tạo hay chưa — kiểm tra trên TS24 trước khi tạo lại'` (shared; `core/errors.ts` dùng lại). `BatchNotice({ running, label, done, total, onStop, summary }: { running: boolean; label: string; done: number; total: number; onStop: () => void; summary: ReactNode | null })`: một khung `tabIndex={-1}` dùng cho cả lúc chạy và lúc xong. `excelCounts(rows: ExcelRow[]): { ok: number; closed: number; open: number; unknown: number; err: number; wait: number }`.

- [ ] Test `ticket-batch.test.ts`: `TypeError('Failed to fetch')` và `ApiError('INTERNAL', 504, 'Lỗi hệ thống, vui lòng thử lại')` đều cho `state: 'unknown'`, `error: TS24_CREATE_UNSURE_MSG`; `ApiError('TS24', 502, 'x')` vẫn `err`, `'x'`.
- [ ] Test `BatchNotice`: khi `running` đổi sang `true`, focus vào khung; chạy xong mà focus đang ở `body` hoặc trong khung thì vào khung kết quả, đang ở chỗ khác thì giữ nguyên; `role="status"` chỉ có chữ lúc bắt đầu và lúc xong, không chứa bộ đếm hay nút.
- [ ] Test màn Excel: kết quả có 4 chip `Tất cả`, `Chưa rõ`, `Lỗi`, `Chưa đóng` (chip đếm 0 thì ẩn), bấm chip lọc đúng dòng; hộp tạo có `highlight` `n khách sẽ nhận email từ TS24. Không thu hồi được.` và câu `Bỏ qua n dòng lỗi.` khi n > 0; hộp "Rời trang?" có nút `Ở lại`; hộp đăng nhập ghi `dòng còn chờ sẽ chạy tiếp`.
- [ ] Code. Ba màn dùng chung `BatchNotice`; nền đang chạy `--amber-bg`. Chip lọc chỉ có ở màn Excel. Ảnh và Email giữ câu tổng kết cũ. Cột Khách xuống dòng.
- [ ] Commit `fix(ts24): dòng chưa rõ luôn bảo kiểm tra trên TS24, kết quả lô tách từng nhóm`

### Task 7: Bỏ dòng trùng và nhớ dòng lỗi của lô trước (L12, L14)

**Files:** Create `features/ts24/excel/last-batch.ts`, `last-batch.test.ts`, `LastBatchCard.tsx`. Modify `useExcelBatch.ts`, `ExcelDialogs.tsx`, `Ts24TicketScreen.tsx`; Test `useExcelBatch.test.ts`, `Ts24TicketScreen.test.tsx`.

**Interfaces — Produces:** `useExcelBatch().dropDups(): void` bỏ các dòng `wait` có `dup`. `saveLastBatch(userId: string, rows: ExcelRow[]): void`, `loadLastBatch(userId: string): LastBatch | null`, `clearLastBatch(userId: string): void`; `LastBatch = { at: string; rows: { line: number; mst: string; khach: string; noiDung: string; state: 'unknown' | 'err'; text: string }[] }`; khóa `ts24-htkh:ts24-last-batch:<userId>`.

- [ ] Test `last-batch`: chỉ lưu `err`, `unknown` và `run`; `run` đọc lại thành `unknown` với `TS24_CREATE_UNSURE_MSG`; không còn dòng nào thì xóa khóa; JSON hỏng hoặc `setItem` ném lỗi thì trả `null`, không ném.
- [ ] Test hook: khóa đã có dòng `run` **trước khi** `createTicket` của dòng đó được gọi; dòng xong thì biến khỏi khóa.
- [ ] Test màn: hộp tạo có nút `Bỏ 2 dòng trùng`; bấm thì hộp vẫn mở, nút chính thành `Tạo 10 ticket`, hết nút phụ; không bấm thì vẫn tạo đủ 12. Mở lại trang khi có lô trước: thẻ hiện, `Xem 3 dòng` mở bảng chỉ xem, không có nút gửi lại; `Đã xử lý, bỏ danh sách` hỏi xác nhận rồi xóa khóa.
- [ ] Code, commit `feat(ts24): bỏ dòng trùng và nhớ dòng lỗi của lô Excel gần nhất`

### Task 8: Lịch làm việc (L22, L23, L24)

**Files:** Modify `features/schedule/{ScheduleScreen,ScheduleTable,ScheduleToolbar,edit-cell}.tsx|ts`, `app/schedule.css`; Create `features/schedule/useDirtyGuard.ts` (tách khối chặn rời trang khỏi `ScheduleScreen`, file đang 317 dòng); Test `ScheduleScreen.edit.test.tsx`, `edit-cell.test.ts`.

**Interfaces — Consumes:** `alt`, `cancelLabel`, `highlight` (Task 3). **Produces:** `editedCells(saved: SchedulePlan, edited: SchedulePlan): Set<string>` (khóa là `cellId`), prop `edited?: Set<string>` của `ScheduleTable`.

- [ ] Test `editedCells`: đổi T7 cho 1 khóa; dời OFF chiều từ T4 sang T5 cho 2 khóa; bấm rồi bấm lại cho tập rỗng, khi đó `edited` về `null` và không còn "chưa lưu".
- [ ] Test màn: ô lệch 40h có `aria-label` kết thúc `, lệch 40h`, ô đã sửa kết thúc `, đã sửa`; chip `2 ô sửa chưa lưu`; "Bỏ thay đổi" hỏi xác nhận rồi trả về bản đã lưu.
- [ ] Test rời đi (đổi tháng và bấm link): ba nút `Ở lại`, `Bỏ thay đổi`, `Lưu nháp`; Lưu gọi `saveDraft` rồi mới đi; lưu lỗi 409 thì ở lại, còn ô đã sửa, hiện lỗi.
- [ ] Test Công bố: `status: 'published'` và không sửa thì nút tắt; 7 cảnh báo thì hộp có 5 dòng và `và 2 cảnh báo khác`; 0 cảnh báo thì không có đoạn nhấn mạnh.
- [ ] Code, commit `feat(web): lịch đánh dấu ô sửa, lưu trước khi rời, liệt kê cảnh báo khi công bố`

### Task 9: KPI team (L9, L10, L29, L30)

**Files:** Modify `packages/shared/src/schedule/follow-up.ts`, `features/team/{MemberPanel,TeamTable,TrendCard,DeptOverviewPanel,FollowUpCard}.tsx`, `app/team.css`; Test các file test tương ứng và `packages/shared/src/schedule/follow-up.test.ts`.

**Interfaces — Produces:** `FollowUp.last8Days: IsoDate[]`, cùng thứ tự và độ dài với `last8`.

- [ ] Test `MemberPanel`: 132 dòng thì hiện 50 và `Đang hiện 50 / 132`; bấm hai lần hiện đủ, nút mất; 50 dòng trở xuống không có nút; đổi người thì về 50. `TeamTable`: Đóng trả focus về nút tên đã bấm.
- [ ] Test `TrendCard`: mỗi cột có số ticket; `Xem bảng số` có bảng Tuần/Tháng, Ticket, Tiền; tiêu đề có `12 tuần gần nhất, không theo kỳ đang chọn` (6 tháng tương ứng); không còn câu "Rê chuột".
- [ ] Test `DeptOverviewPanel`: `range.end` sau hôm nay thì có câu `Kỳ đang chạy mới tới 22/12, kỳ trước đã đủ ngày. Cột Thay đổi chưa phản ánh cả kỳ.` với ngày hôm nay giờ Việt Nam; kỳ đã xong thì không. Không đổi cách tính %.
- [ ] Test `reportFollowUp`: `last8Days` là 8 ngày làm việc cuối; `FollowUpCard`: chấm có nhãn `16/12: Chưa gửi`. `TeamTable`: `totals.total === 0` thì hiện `Kỳ này team chưa có báo cáo nào. Chọn kỳ khác để xem số liệu.` thay hàng thẻ số, vẫn giữ bảng thành viên.
- [ ] Code, commit `feat(web): KPI team giới hạn dòng chi tiết, số liệu biểu đồ đọc được, chấm có ngày`

### Task 10: Kiểm toàn bộ và tài liệu

- [ ] `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm turbo build --filter=@ts24-htkh/web`; sạch.
- [ ] `detect` trên `apps/web/src`: không có lỗi chính, số cảnh báo không tăng so với 57.
- [ ] Chụp 4 màn chính và một trạng thái tải lỗi ở 1440 và 375, sáng và tối, vào `docs/superpowers/specs/gd2-shots/`. Chạy `tauri dev`, xem `/kpi` và `/schedule`.
- [ ] Cập nhật `apps/web/DESIGN.md` (LoadError, nền vàng khi đang chạy, chấm khác hình), `docs/architecture.md` (component và file mới), `docs/specs/ts24.md` (bỏ dòng trùng, nhớ lô trước), kết quả GĐ 1 và GĐ 2 trong lộ trình. Chạy `graphify update .`.
- [ ] Subagent review cả nhánh so với `main`; sửa Critical/Important bằng test trước.
- [ ] Commit `docs(web): kết quả GĐ 2`; dừng, chờ người dùng duyệt ảnh trước khi mở PR.

## Không làm ở GĐ 2

L8, L11, L26–L28 (GĐ 3), L25, L31, L32 (GĐ 4), P3 trừ phần đi kèm (tên bảng KPI, `aria-describedby`). Màn Email chưa có bỏ dòng trùng, nhớ lô trước hay chip lọc: GĐ 1 chỉ đo màn Ticket.
