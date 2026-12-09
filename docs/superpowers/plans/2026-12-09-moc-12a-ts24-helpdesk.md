# Mốc 12a: TS24 Helpdesk (điều hướng, Cấu hình TS24, Tạo từ ảnh, Đóng ticket) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gom TS24 vào mục Sidebar "TS24 Helpdesk" có 5 nút AppBar, làm lại Cấu hình TS24 y chang HTKH-KPI với ô chọn nạp từ Odoo, bổ sung Tạo từ ảnh, làm màn Đóng ticket.

**Architecture:** Theo 5 lớp hiện có. `shared` thêm kiểu/schema/hàm thuần; `db` thêm 2 cột `ts24_ticket` và hàm đọc; `core` thêm `options`, `info`, `mine` (Odoo chỉ gọi ở `core`); route mỏng dưới `api/v1/ts24`; giao diện trong `features/ts24` và `components/shell`.

**Tech Stack:** Next.js 16, React 19, TypeScript strict, zod, postgres.js, Supabase migration, vitest + Testing Library, `motion` (đã có, PR #42).

**Spec:** `docs/superpowers/specs/2026-12-09-moc-12-ts24-helpdesk-design.md` (mục 5.1–5.5). Mẫu: `2026-12-09-moc-12-ts24-helpdesk-mockup-1.html`, `-mockup-2.html` (mục ①, ②, ⑤, 375px).

## Global Constraints

- Nhãn tiếng Anh giữ nguyên văn: `Ticket Type`, `Team`, `Team Head`, `Assigned User`, `Ticket Subject Type`, `Category`, `Sub Category`, `Tags`. Không dịch.
- Thứ tự ô Template: Ticket Type → Team → Team Head → Assigned User → Ticket Subject Type → Category → Sub Category → Tags.
- Team Head luôn là Trưởng phòng; Assigned User luôn là chính người dùng; cả hai chỉ hiển thị.
- Thứ tự nút AppBar: `Tạo từ ảnh` · `Ticket` · `Email` · `Đóng ticket` (+ số) · `Cấu hình TS24`.
- Mọi thao tác ghi qua `ConfirmDialog`, trừ `Thêm lại dòng nháp`.
- Không bao giờ tự gửi lại `helpdesk.ticket.create`. `TS24_AUTH` mở `Ts24LoginDialog`.
- Hiệu ứng/loading chỉ dùng `motion.css`, `PageSkeleton` có sẵn.
- File ≤ ~200 dòng; thông báo tiếng Việt; ngày giờ hiển thị `Asia/Ho_Chi_Minh`, dạng `dd/MM HH:mm`.
- Mỗi task một commit, Conventional Commits, scope là package (`feat(shared)`, `feat(db)`, `feat(core)`, `feat(web)`).

## Review Focus

1. Danh sách Odoo > 500 mục (`truncated`) → ô chọn vẫn chọn được qua tìm trên TS24, không mất mục. Test ở Task 7.
2. Đổi trạng thái "tự điền" ↔ "đã sửa tay", hiện lỗi bắt buộc → chiều cao form không đổi. Test ở Task 8.
3. Ticket đã đóng tay trên TS24 từ lâu → không hiện trong "7 ngày" (dùng `close_date`). Test ở Task 3.
4. Hết phiên TS24 giữa lúc đóng lô → mở đăng nhập, chỉ đóng tiếp phần chưa đóng, không đóng trùng. Test ở Task 11.
5. Rời trang Cấu hình/đổi tab khi chưa lưu → hỏi trước, không mất thay đổi. Test ở Task 9.

---

### Task 1: Migration và repository `ts24_ticket`

**Files:**
- Create: `supabase/migrations/<timestamp>_ts24_ticket_draft.sql` (tạo bằng `pnpm supabase migration new ts24_ticket_draft`)
- Modify: `packages/db/src/repositories/ts24-ticket.repository.ts`, `packages/core/src/unit-of-work.ts:84-87`
- Test: `packages/db/src/repositories/ts24.repository.db.test.ts`

**Interfaces:**
- Produces:
  - Cột `noi_dung text not null default ''`, `draft jsonb` (null được; ticket cũ là null).
  - `Ts24TicketInsert` thêm `noiDung: string; draft: Ts24TicketDraft | null`; `kind: 'image' | 'excel' | 'email'`. (`Ts24TicketDraft` khai báo ở `shared` — Task 2; làm Task 2 trước nếu cần import.)
  - `listMine(userId: string, closedSince: Date): Promise<Ts24TicketRow[]>` — mọi ticket `status='created'` + ticket `closed` có `closed_at >= closedSince`; sắp `created_at` giảm dần.
  - `type Ts24TicketRow = { odooId: number; name: string; title: string; noiDung: string; draft: Ts24TicketDraft | null; status: 'created' | 'closed'; createdAt: string; closedAt: string | null }` (ISO), export từ `shared` (Task 2).
  - `markClosed(userId, odooIds, closedAt?: Record<number, string>)` — `closed_at` theo map khi có, không thì `now()`.
  - `Ts24TicketStore` thêm `'listMine'`.

- [ ] **Step 1:** Test DB: `listMine trả ticket mở và ticket đóng trong khoảng` (3 ticket: mở; đóng hôm qua; đóng 10 ngày trước → `listMine(u, now-7d)` trả 2, `created_at` giảm dần); `markClosed dùng closedAt khi có` (`'2026-11-01T00:00:00Z'`); `insert lưu noiDung và draft`.
- [ ] **Step 2:** `pnpm supabase start`; `pnpm --filter @ts24-htkh/db test:db` → FAIL.
- [ ] **Step 3:** Migration `alter table public.ts24_ticket add column noi_dung text not null default '', add column draft jsonb;`; sửa repository, `Ts24TicketStore`; `pnpm supabase db reset`; `pnpm --filter @ts24-htkh/db gen:types`.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/db test:db`, `pnpm check:rls` → PASS.
- [ ] **Step 5:** Commit `feat(db): lưu nội dung và dòng nháp của ticket TS24`.

### Task 2: Thuần `shared` cho 12a

**Files:**
- Modify: `packages/shared/src/ts24/template.ts`, `packages/shared/src/ts24/ticket.ts`
- Test: `packages/shared/src/ts24/template.test.ts`, `packages/shared/src/ts24/ticket.test.ts`

**Interfaces:**
- Produces:
  - `type Ts24OptionField = 'ticketType' | 'team' | 'subject' | 'category' | 'subCategory' | 'tag'`; `TS24_OPTION_FIELDS` theo thứ tự đó; `TS24_OPTIONS_MAX = 500`.
  - `Ts24Settings` bỏ `ticketTypes`, `tags`.
  - `type Ts24TicketDraft = { kenh1: string; kenh2: string; phanLoai: string; count: 1 | 2 }`; `type Ts24TicketRow` (Task 1).
  - `ts24DraftRows(ticketName, kenhRows, noiDung, count: 1 | 2 = 2)` — `count=1` chỉ trả dòng `kenh2`.
  - `ts24CreateTicketSchema` thêm `draft` (zod của `Ts24TicketDraft`, chuỗi ≤ 100).
  - `ts24TicketRefSchema`: trim, viết hoa; nhận `TICKET/<1-12 số>` hoặc `<1-12 số>`; lỗi nguyên văn "Mã ticket phải có dạng TICKET/123 hoặc số id".
  - `ts24IsClosedStage(stageId: number, stageName: string): boolean` — `stageId === 1 || /^(đã đóng|closed)$/i.test(stageName)`.
  - `type Ts24MineTicket = Ts24TicketRow & { stage: string | null }` (`null` = chưa đọc TS24, `''` = không thấy trên TS24); `type Ts24Mine = { items: Ts24MineTicket[]; synced: string[] }`.
  - `ts24Fold(s: string): string` — bỏ dấu (đ→d), chữ thường.

- [ ] **Step 1:** Test: `ts24DraftRows(...,1)` 1 dòng kênh hoàn thành; `ts24TicketRefSchema` nhận `ticket/712701 `, `712701`, từ chối `ABC`; `ts24IsClosedStage(1,'x')`, `(7,'Closed')` true, `(2,'Mới')` false; `ts24Fold('Hỗ Trợ Đặc') === 'ho tro dac'`; `ts24CreateTicketSchema` từ chối thiếu `draft`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/shared test` → FAIL.
- [ ] **Step 3:** Cài đặt. Chỗ dùng `settings.ticketTypes/tags` bị typecheck báo: tạm truyền `undefined` (Task 4, 8 thay hẳn) để nhánh vẫn build.
- [ ] **Step 4:** `pnpm turbo typecheck test --filter=@ts24-htkh/shared` → PASS.
- [ ] **Step 5:** Commit `feat(shared): kiểu và luật thuần cho TS24 Helpdesk`.

### Task 3: `Ts24TicketService`: lưu nháp, `mine`, `info`

**Files:**
- Modify: `packages/core/src/modules/ts24/ts24-ticket.service.ts` (tách `ts24-ticket-mine.ts` nếu > 200 dòng)
- Test: `ts24-ticket.service.test.ts`, tạo `ts24-ticket.mine.test.ts`

**Interfaces:**
- Produces:
  - `create` ghi thêm `noiDung: input.noiDung, draft: input.draft`.
  - `mine(actor, { sync }: { sync: boolean }): Promise<Ts24Mine>` — quyền `ts24.use`; `closedSince` = now − 7 ngày. `sync=false`: chỉ DB, `stage = null`, không gọi Odoo/`withSession`. `sync=true`: `helpdesk.ticket` `search_read [['id','in',ids]]` fields `['stage_id','close_date']` cho tối đa 50 ticket mở gần nhất; ticket `ts24IsClosedStage` → `markClosed(actor.id, ids, map)` (`close_date` Odoo `'YYYY-MM-DD HH:mm:ss'` UTC → ISO; `false` thì bỏ khỏi map) và tên vào `synced`; đọc lại DB sau khi ghi; ticket không có trên Odoo `stage = ''`.
  - `info(actor, ref): Promise<Partial<Record<Ts24OptionField, Ts24Pick | null>>>` — như `ts24TicketInfo_` cũ (`HTKH-KPI/app/src/Ts24.js:175-196`): fields `ticket_type, tag_ids, team_id, subject_id, category_id, sub_category_id`, tag đầu đọc tên ở `helpdesk.tags`; không thấy → `ValidationError('Không tìm thấy ticket <REF> trên TS24')`.

- [ ] **Step 1:** Test (fake odoo/store theo mẫu test hiện có): `create lưu noiDung và draft`; `mine sync=false không gọi odoo`; `mine sync=true đánh dấu đóng stage 1 với close_date`; `mine sync=true dùng giờ đồng bộ khi close_date false`; `mine ghi stage rỗng khi không thấy trên TS24`; `info đọc đủ 6 trường`; `info báo lỗi khi không thấy`; quyền: tài khoản không có `ts24.use` bị chặn, có thì được.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/core test` → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** `pnpm turbo typecheck test --filter=@ts24-htkh/core` → PASS.
- [ ] **Step 5:** Commit `feat(core): ticket của tôi, đồng bộ trạng thái và thông tin ticket TS24`.

### Task 4: `Ts24TemplateService.options`, `settings` gọn

**Files:**
- Modify: `packages/core/src/modules/ts24/ts24-template.service.ts`
- Test: `ts24-template.service.test.ts`

**Interfaces:**
- Produces: `options(actor, field: Ts24OptionField): Promise<{ items: Ts24Pick[]; truncated: boolean }>` — `search_read [[]]`, `fields ['name']`, `order 'name'`, `limit TS24_OPTIONS_MAX + 1`; trả 500 đầu, `truncated` khi có dòng 501. `settings` bỏ `list(ticketType)`, `list(tag)`.

- [ ] **Step 1:** Test: `options sắp theo tên`, `options truncated khi 501 dòng`, `settings không còn nạp toàn bộ ticketType/tag`, quyền chặn/cho.
- [ ] **Step 2:** Test core → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Test core → PASS.
- [ ] **Step 5:** Commit `feat(core): nạp danh sách chọn từ Odoo cho Template TS24`.

### Task 5: Route API và `api-client`

**Files:**
- Create: `apps/web/src/app/api/v1/ts24/options/route.ts` (`GET ?field=`), `ts24/tickets/mine/route.ts` (`GET ?sync=1|0`), `ts24/tickets/info/route.ts` (`GET ?ref=`)
- Modify: `apps/web/src/lib/api-client.ts:167-187`

**Interfaces:**
- Produces (`apiClient.ts24`): `options(field)`, `mine(sync: boolean): Promise<Ts24Mine>`, `info(ref)`.
- Route theo mẫu `ts24/tickets/close/route.ts`: `handle` → `requireUser` → `parseVi` (zod cho query: `field` ∈ `TS24_OPTION_FIELDS`, `ref` theo `ts24TicketRefSchema`) → service; `maxDuration = 60`.

- [ ] **Step 1:** Nếu repo có mẫu test route thì thêm `options field sai → 400`; không có thì dựa vào test service.
- [ ] **Step 2–4:** Cài đặt; `pnpm turbo lint typecheck test --filter=@ts24-htkh/web`, `pnpm depcruise` → PASS.
- [ ] **Step 5:** Commit `feat(web): API danh sách chọn, ticket của tôi, thông tin ticket TS24`.

### Task 6: Điều hướng: Sidebar, AppBar 5 nút, trang tạm

**Files:**
- Modify: `apps/web/src/components/shell/nav.ts`, `nav.test.ts`, `TopBar.tsx`, `TopBar.test.tsx`, `AppShell.tsx`, `apps/web/src/app/(pages)/(app)/layout.tsx`, CSS shell
- Create: `(app)/ts24/page.tsx` (`redirect('/ts24/images')`), `ts24/ticket/page.tsx`, `ts24/email/page.tsx` (thẻ "Đang làm ở mốc 12b" / "12c"), `ts24/close/page.tsx`, `apps/web/src/features/ts24/Ts24Tabs.tsx`, `useOpenCount.ts`, `Ts24Tabs.test.tsx`

**Interfaces:**
- `NAV_ITEMS`: bỏ `/ts24/images`, `/ts24/settings`; thêm `{ href: '/ts24', label: 'TS24 Helpdesk', icon: 'ts24' }` ngay sau `/kpi`. `isActive('/ts24', p)` true khi `p` bắt đầu bằng `/ts24`; mục khác giữ so khớp đúng.
- `TopBar` thêm prop `tabs?: ReactNode`; có `tabs` thì không hiện pill tuần. `components/` không import `features/`: `(app)/layout.tsx` truyền `<Ts24Tabs />` qua `AppShell` (như `userMenu`); `AppShell` chỉ đưa xuống `TopBar` khi `pathname.startsWith('/ts24')`.
- `Ts24Tabs`: `nav aria-label="TS24 Helpdesk"`, 5 `Link`, nút hiện tại `aria-current="page"`, `scrollIntoView({ inline: 'nearest', block: 'nearest' })` khi đổi trang; số trên `Đóng ticket` từ `useOpenCount()`.
- `useOpenCount(): number | null` — `apiClient.ts24.status()`; chỉ khi `loggedIn` mới gọi `mine(false)` và đếm `status === 'created'`; lỗi/chưa đăng nhập → `null`, không mở đăng nhập. Làm mới khi `window` phát `'ts24:tickets-changed'`.
- CSS: dưới 768px nhóm nút xuống hàng 2 của AppBar, `overflow-x: auto`.

- [ ] **Step 1:** Test: mục "TS24 Helpdesk" ngay sau "Báo cáo KPI", không còn 2 mục cũ; `isActive('/ts24','/ts24/close')` true, `isActive('/kpi','/kpi/mine')` false; `Ts24Tabs` 5 nhãn đúng thứ tự, `aria-current` đúng; số `3` khi đã đăng nhập và `mine` có 3 ticket mở; không có số khi chưa đăng nhập; `TopBar` có `tabs` thì không có pill "Tuần".
- [ ] **Step 2:** Test web → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Test web, `pnpm depcruise` → PASS.
- [ ] **Step 5:** Commit `feat(web): mục TS24 Helpdesk và 5 nút trên AppBar`.

### Task 7: Ô chọn Odoo `OdooSelect`

**Files:**
- Create: `apps/web/src/features/ts24/OdooSelect.tsx`, `useOdooOptions.ts`, `OdooSelect.test.tsx`

**Interfaces:**
- `useOdooOptions(field, onAuthLost): { items: Ts24Pick[] | null; truncated: boolean; error: string | null; load(): void }` — nạp một lần mỗi phiên trang (bộ nhớ module theo `field`; xóa khi đăng xuất TS24).
- `<OdooSelect id field value onChange onAuthLost invalid? disabled? />` — nút `role="combobox"` `aria-expanded`, hiện `value?.name` hoặc `— Chọn —` + ▾; mở: ô `Lọc…` (lọc bằng `ts24Fold`), `role="listbox"`, ↑/↓/Enter/Esc (Esc trả focus về nút); dòng cuối `N mục · nạp từ TS24`; `truncated` thì thêm "Còn nữa, gõ để tìm trên TS24" và khi lọc ≥ 2 ký tự gộp kết quả `apiClient.ts24.search(field, q)`; lỗi có nút `Thử lại`; giá trị không có trong danh sách hiện kèm "(không còn trên TS24)". Danh sách là popover nổi, không đẩy bố cục.

- [ ] **Step 1:** Test: mở lần đầu gọi `options` 1 lần, mở lại không gọi; gõ `ho tro` lọc ra `Hỗ trợ`; Enter chọn và gọi `onChange`; Esc đóng; `truncated` + gõ `ab` gọi `search`; lỗi hiện `Thử lại`; `TS24_AUTH` gọi `onAuthLost`.
- [ ] **Step 2:** Test web → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Test web → PASS.
- [ ] **Step 5:** Commit `feat(web): ô chọn nạp danh sách từ Odoo TS24`.

### Task 8: Form Template theo bản cũ

**Files:**
- Rewrite: `apps/web/src/features/ts24/TemplateForm.tsx` (tách `TemplateField.tsx`, `TemplateSections.tsx`), CSS
- Delete: `PickBox.tsx` (không còn chỗ dùng)
- Test: `TemplateForm.test.tsx` (mới; dời ca liên quan khỏi `Ts24SettingsScreen.test.tsx`)

**Interfaces:**
- Consumes: `OdooSelect`, `apiClient.ts24.info`, `ts24EffectiveTemplate`, `ts24KenhRows`, `ts24Title`, `TS24_LOG_NOTE_DEFAULT`.
- Produces: `<TemplateForm kind settings value onChange onSave onAuthLost />` (giá trị do màn cha giữ để biết `dirty`).
  - `TemplateField({ id, label, required, state: 'auto' | 'manual' | null, onReset, hint, error, children })`: lưới `grid-template-rows: 20px 36px 18px`; nhãn trái, trạng thái phải (`tự điền` / `đã sửa tay · ` + nút `Khôi phục`); tầng 3 là `error` (`role="alert"`) nếu có, không thì `hint`.
  - Mục và chữ nguyên văn theo spec 5.2 bước 1–7 và mẫu 1: "Điền nhanh từ một ticket có sẵn:", "Lấy thông tin", "Tiêu đề", "Kênh tiếp nhận mặc định", "C · Chat Nhận thông tin", "PI · PI Nhận thông tin", "Tên viết tắt", "Xem trước tiêu đề", "Thông tin ticket trên TS24", "Dòng nháp ở màn Báo cáo — mỗi ticket thêm 2 dòng", "Dòng 1 · Kênh tiếp nhận", "Dòng 2 · Kênh hoàn thành", "Phân loại Ticket", "Log note", "Nhóm", "Dùng mẫu log note chuẩn", "Khôi phục giá trị tự điền", "Hủy", "Lưu template". Gợi ý: Team Head "Luôn là Trưởng phòng", Assigned User "Luôn là chính bạn", Ticket Subject Type "Theo team của bạn"; gợi ý Kênh, Tên viết tắt, câu dưới mục Dòng nháp lấy nguyên văn `HTKH-KPI/app/src/ui/Ts24.html:257-265`.
  - Lỗi bắt buộc khi bấm Lưu: "Vui lòng chọn Ticket Type", "Vui lòng chọn Team", "Vui lòng chọn Tags".
  - `Lấy thông tin`: `info(ref)` → điền 6 ô; ô tự điền thành `manual`; lỗi ở tầng 3 của ô mã.

- [ ] **Step 1:** Test: nhãn đúng nguyên văn và đúng thứ tự; tab Email không có mục Tiêu đề/Dòng nháp/Log note và có câu "Mỗi email tạo 1 ticket…"; Team Head/Assigned User không phải ô nhập; sửa Category → "đã sửa tay · Khôi phục", bấm `Khôi phục` → "tự điền"; mọi ô có `gridTemplateRows` `20px 36px 18px` trước và sau khi hiện lỗi; Lưu thiếu Tags → "Vui lòng chọn Tags", không gọi `onSave`; `Lấy thông tin` điền ô và đánh dấu đã sửa tay; `Khôi phục giá trị tự điền` bỏ hết `manual`.
- [ ] **Step 2:** Test web → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Test web → PASS.
- [ ] **Step 5:** Commit `feat(web): làm lại form Cấu hình Template TS24 theo bản cũ`.

### Task 9: Màn Cấu hình TS24 (tab, lưu, hủy, rời trang)

**Files:**
- Modify: `apps/web/src/features/ts24/Ts24SettingsScreen.tsx`, `TemplateCard.tsx`, `Ts24SettingsScreen.test.tsx`; dời `images/useLeaveGuard.ts` lên `features/ts24/` (cập nhật import).

**Interfaces:**
- Thẻ "Cấu hình Template": `role="tablist"`, 2 tab `Ticket`, `Email thông báo`; ←/→ đổi tab; `?tab=email` mở sẵn.
- Lưu: `ConfirmDialog` (tiêu đề "Lưu template", nút "Lưu template") → `saveTemplate` → toast "Đã lưu Template Ticket" / "Đã lưu Template Email thông báo".
- Hủy: về giá trị đã lưu, không hỏi.
- Đổi tab khi `dirty`: `ConfirmDialog` "Bỏ thay đổi chưa lưu?"; `useLeaveGuard(dirty)` cho rời trang.

- [ ] **Step 1:** Test: mặc định tab Ticket; `?tab=email` mở Email; ArrowRight đổi tab; đang sửa mà đổi tab → hỏi, chọn Hủy giữ nguyên tab và giá trị; Lưu → ConfirmDialog → `saveTemplate`; Hủy trả giá trị đã lưu.
- [ ] **Step 2:** Test web → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Test web → PASS.
- [ ] **Step 5:** Commit `feat(web): màn Cấu hình TS24 hai tab, hỏi trước khi bỏ thay đổi`.

### Task 10: Tạo từ ảnh: dải Template, Ticket Type/Tags theo đợt, lưu nháp

**Files:**
- Modify: `apps/web/src/features/ts24/images/Ts24ImagesScreen.tsx`, `useTicketBatch.ts`, `Ts24ImagesScreen.test.tsx`
- Create: `apps/web/src/features/ts24/TemplateSummary.tsx` (dùng lại ở 12b, 12c)

**Interfaces:**
- `TemplateSummary({ kind, template })`: "Template Ticket: Team **…** · Team Head **…** · Assigned User **…** · <Subject> · <Category> / <Sub Category>" + `Link` `Sửa template` → `/ts24/settings?tab=ticket|email`.
- Màn có `OdooSelect` `Ticket Type`*, `Tags`* khởi đầu từ Template, chỉ áp dụng cho đợt; gợi ý nguyên văn "Đổi Ticket Type, Tags ở đây chỉ áp dụng cho đợt ảnh này, không đổi Template."; `disabled` khi lô chạy; thiếu → lỗi ở tầng 3, không cho tạo.
- `useTicketBatch` gửi `draft: { ...ts24KenhRows(...), count: 2 }`; sau lô phát `'ts24:tickets-changed'`.

- [ ] **Step 1:** Test: dải tóm tắt có tên Team Head/Assigned User; đổi Tags rồi tạo → `create` nhận `tag` mới và `draft` đúng, `saveTemplate` không bị gọi; ô `disabled` khi lô chạy.
- [ ] **Step 2:** Test web → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Test web → PASS.
- [ ] **Step 5:** Commit `feat(web): tạo từ ảnh chọn Ticket Type, Tags theo đợt`.

### Task 11: Màn Đóng ticket

**Files:**
- Create: `apps/web/src/features/ts24/close/Ts24CloseScreen.tsx`, `CloseList.tsx`, `useCloseTickets.ts`, `Ts24CloseScreen.test.tsx`; `ts24/close/page.tsx` render màn này.

**Interfaces:**
- Consumes: `apiClient.ts24.mine(true)`, `apiClient.ts24.close(ids)`, `ts24DraftRows`, `useKpiDraft(me.id).addRows`, `ConfirmDialog`, `Ts24LoginDialog`, `TS24_CLOSE_BATCH`, `useLeaveGuard`.
- Theo spec 5.5 và mẫu 2 mục ⑤:
  - Câu dẫn nguyên văn `HTKH-KPI/app/src/ui/Ts24.html:841`.
  - `synced` → "Đã đóng trên TS24: a, b".
  - Dòng mở: checkbox (tích sẵn khi `stage === 'Mới'`), `<name> · <noiDung || title> · tạo dd/MM HH:mm`, nhãn stage (`''` → "không thấy trên TS24"), cột trạng thái, `Thêm lại dòng nháp` (tắt, `title`="Ticket tạo trước khi có tính năng này" khi `draft === null`).
  - Trống: "Không có ticket nào chưa đóng." / "Chưa có ticket nào đóng trong 7 ngày gần đây."
  - `Đóng N ticket` → `ConfirmDialog` (tiêu đề "Đóng ticket", liệt kê mã) → chia lô `TS24_CLOSE_BATCH`; dòng `Đang đóng…` / `✓ Đã đóng` / `✗ <message>`; `TS24_AUTH` → `Ts24LoginDialog`, xong gửi lại chỉ id chưa `ok`; hủy đăng nhập → dừng, dòng còn lại về chờ. Tổng kết "Đã đóng x ticket; lỗi y ticket." (toast + `role="status"`). Đang chạy khóa checkbox, nút; `useLeaveGuard(running)`; xong phát `'ts24:tickets-changed'`.
  - Mục "Đã đóng trong 7 ngày gần đây": `<name> · <noiDung || title> · đóng dd/MM HH:mm` + `Thêm lại dòng nháp`.
  - `Thêm lại dòng nháp`: `addRows(ts24DraftRows(name, draft, noiDung || title, draft.count))`, toast "Đã thêm lại N dòng nháp của <name> vào Báo cáo".
  - Dưới 768px: mỗi ticket một thẻ, nút xuống dưới.

- [ ] **Step 1:** Test: tích sẵn đúng stage "Mới"; ConfirmDialog liệt kê mã; 60 ticket → `close` gọi 2 lần (50 + 10); `TS24_AUTH` lần đầu → đăng nhập xong chỉ gửi id chưa đóng; hủy đăng nhập → dừng; `Thêm lại dòng nháp` gọi `addRows` 2 dòng; nút tắt khi `draft` null; hiện "Đã đóng trên TS24: TICKET/1".
- [ ] **Step 2:** Test web → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Test web → PASS.
- [ ] **Step 5:** Commit `feat(web): màn Đóng ticket TS24`.

### Task 12: Tài liệu, ảnh chụp, chạy thử thật

**Files:**
- Modify: `docs/architecture.md` (cây thư mục, đoạn TS24: `close/`, `OdooSelect`, route mới, `nav`), `docs/specs/ts24.md` (API, cột, màn mới), spec Mốc 12 mục 5.5 (cột `draft` là `{kenh1,kenh2,phanLoai,count}` null được).

- [ ] **Step 1:** `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm check:rls` → sạch.
- [ ] **Step 2:** Chạy web, chụp `/ts24/settings` (tab Ticket, tab Email, ô Category mở), `/ts24/images`, `/ts24/close` ở 1440px và 375px; so với mẫu 1, 2; gửi người dùng duyệt.
- [ ] **Step 3:** Thử thật (chỉ khi người dùng đồng ý, ticket do người dùng chỉ định): nạp 6 danh sách; `Lấy thông tin`; mở Đóng ticket (đồng bộ stage, `close_date` có trên TS24); đóng 1 ticket thử. Ghi kết quả vào `docs/specs/ts24.md`.
- [ ] **Step 4:** `graphify update .`.
- [ ] **Step 5:** Commit `docs: kiến trúc và spec TS24 sau mốc 12a`.

Sau Task 12: review cả nhánh bằng subagent; sửa Critical/Important (test fail trước); chạy migration trên staging trước khi push nhánh (runbook `docs/runbooks/staging.md`, cần người dùng đồng ý); mở PR khi người dùng đồng ý.
