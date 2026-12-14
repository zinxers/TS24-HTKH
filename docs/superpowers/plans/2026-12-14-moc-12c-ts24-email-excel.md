# Mốc 12c: Email thông báo từ Excel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang `/ts24/email` gửi email thông báo từ file Excel: mỗi dòng tạo 1 ticket, gửi Reply (`message_post`) cho liên hệ có email đó, đóng ticket, thêm 1 dòng nháp vào Báo cáo; làm lại y chang bản cũ.

**Architecture:** Trình duyệt gửi nguyên file `.xlsx` lên `POST /api/v1/ts24/excel/email`; `Ts24TicketService.readEmailExcel` đọc bằng `readFirstSheet` (12b), kiểm dòng bằng `ts24EmailSheetRows` (shared) và tra khách + liên hệ. Mỗi dòng gọi `POST /api/v1/ts24/emails` (`Ts24TicketService.createEmail`, file `ts24-ticket-email.ts`): tìm/tạo liên hệ → tạo ticket → `message_post` → đóng nếu mail đã gửi → ghi `audit_log`. Lô chạy tuần tự bằng `runTicketBatch` (`parallel: 1`).

**Tech Stack:** TypeScript strict, Next.js route handler, `fflate`, zod, React, vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-moc-12-ts24-helpdesk-design.md` mục 5.7 (và 2, 3, 7). Mẫu đã duyệt: `docs/superpowers/specs/2026-12-09-moc-12-ts24-helpdesk-mockup-2.html` mục ④ Email và 375px.
**Nguồn luật bản cũ (chỉ đọc):** `D:\Downloads\AI\HTKH-KPI\app\src\Pure.js:1446-1460, 1472-1486` (`ts24SheetRows` nhánh email, `TS24_EMAIL_RE`, `ts24MailMatch`, `ts24MailHtml`), `app/src/Ts24.js:268-276, 334-359, 394-403, 436-482` (payload, `ts24Company_`, `ts24MailPartner_`, tạo ticket, gửi mail, đóng), `app/src/Config.js:68-69`, `app/src/ui/Ts24.html:559-572, 630-670, 715-725, 759-829, 1008-1012`.

**Nhánh:** `feat/moc-12c-ts24-email` từ `main` (8d17914).

## Global Constraints

- **Không bao giờ tự gửi lại** `helpdesk.ticket.create` hay `message_post`. Request mất (`unknown`) không gửi lại.
- Câu chữ nguyên văn bản cũ (trích trong từng task). Gạch dài trong câu bản cũ là `—` (U+2014), không gõ `-`.
- `TS24_MAIL_UNSURE_MSG = 'Không rõ mail đã được gửi hay chưa — kiểm tra trên TS24 trước khi gửi lại'`.
- `TS24_NAME_ONLY_MSG = 'Không có khách mang đúng MST này (chỉ khớp theo tên) nên không tạo liên hệ mới — kiểm tra lại MST'`.
- Lỗi file như 12b: `Không đọc được file Excel, vui lòng kiểm tra lại`, `File quá lớn (tối đa 5 MB)`, `Tối đa 200 dòng mỗi file`, `File không có dòng dữ liệu`.
- Ghi `ts24_ticket` với `kind = 'email'` (DB đã cho phép), `kenh = 'C'`, `noi_dung` = Tiêu đề, `draft = {kenh1, kenh2, phanLoai, count: 1}`. Không cần migration.
- Lô Email chạy **tuần tự** (`parallel: 1`). `TS24_AUTH` chờ đăng nhập rồi chạy tiếp; khóa rời trang khi chạy (`useLeaveGuard`).
- Mọi thao tác ghi qua `ConfirmDialog`. Hiệu ứng dùng `motion.css`, `BusyLabel`, `PageSkeleton`.
- Route mới gọi `requireUser()`; service gọi `Ts24Policy.assert(actor, 'ts24.use')` trước mọi việc khác.
- File ≤ 200 dòng (`ts24-ticket.service.ts` đã 217 dòng: phần Email đặt ở file mới); depcruise sạch; giao diện chỉ gọi API qua `lib/api-client.ts`.

## Quyết định lệch spec (chờ người dùng duyệt)

1. **Tìm/tạo liên hệ trước khi tạo ticket** (spec 5.7 ghi "tạo ticket → tạo liên hệ"). Lý do: bản cũ làm vậy (`Ts24.js:394-403`), vì `partner_id` của ticket phải là liên hệ nhận mail.
2. **Server trả `mailed: null`** (mất kết nối lúc `message_post`): dòng hiện `?` thay cho `✓` của bản cũ, theo spec 5.7. Phần chữ sau dấu vẫn nguyên văn bản cũ.
3. **Route gửi riêng `POST /api/v1/ts24/emails`**, không gộp vào `POST /ts24/tickets` (bản cũ gộp bằng `kind`). Lý do: input khác hẳn (không `partnerId`, `logNote`, ảnh), schema riêng dễ kiểm hơn.

## Review Focus

1. Mất kết nối đúng lúc `message_post`: không đóng ticket, không thêm dòng nháp, dòng `?`, không gửi lại. Test ở Task 4 và Task 6.
2. Hết phiên TS24 **sau khi** ticket đã tạo (lúc `message_post` hay đóng): server không ném `TS24_AUTH` (client sẽ chạy lại dòng, tạo ticket thứ hai); trả `mailed: false` + warning. Test ở Task 4.
3. Email trong Excel khác hoa/thường với email liên hệ trên TS24, hoặc liên hệ có nhiều email (`a@x.vn; b@x.vn`): vẫn khớp, không tạo liên hệ trùng. Test ở Task 1.
4. Hai dòng cùng MST + email mới: dòng sau dùng liên hệ dòng trước đã tạo (server tìm lại trong công ty trước khi tạo), không tạo liên hệ thứ hai. Test ở Task 4.
5. Tiêu đề, Nội dung có `<`, `&`, xuống dòng: mail escape HTML, xuống dòng thành `<br>`. Test ở Task 1.

---

### Task 1: Hàm thuần Email + thử gửi mail thật (CỔNG)

**Files:**
- Create: `packages/shared/src/ts24/email.ts`, `packages/shared/src/ts24/email.test.ts`
- Modify: `packages/shared/src/index.ts` (export)
- Tạm, **không commit**: `tools/set-password/src/ts24-mail-probe.ts` (thêm vào `.git/info/exclude`)

**Interfaces:**
- Produces: `TS24_EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/`; `TS24_MAIL_UNSURE_MSG`, `TS24_NAME_ONLY_MSG` (Global Constraints); `ts24MailMatch<T extends { email: string | false }>(candidates: T[], email: string): T | null`; `ts24MailHtml(text: string): string`; `ts24MailBody(title: string, body: string): string` = `<p><b>${ts24MailHtml(title)}</b></p>${ts24MailHtml(body)}`; `ts24Company(candidates: Ts24PartnerCand[]): { id: number; name: string; vat: string } | null`; type `Ts24PartnerCand = { id: number; name: string; vat: string | false; email: string | false; is_company: boolean; parent_id: [number, string] | false }`.

- [ ] **Step 1: Write the failing tests** (`email.test.ts`):
  - `ts24MailMatch khớp không phân biệt hoa thường và trong danh sách nhiều email`: cands `[{id:1,email:'A@x.vn; b@x.vn'},{id:2,email:false}]`, `ts24MailMatch(c, ' b@X.vn ')?.id === 1`; `ts24MailMatch(c,'c@x.vn') === null`.
  - `ts24MailHtml escape và xuống dòng`: `ts24MailHtml('a<b> & "c"\r\nd\'e')` = `'a&lt;b&gt; &amp; &quot;c&quot;<br>d&#39;e'`.
  - `ts24MailBody`: `ts24MailBody('T<1>', 'x')` = `'<p><b>T&lt;1&gt;</b></p>x'`.
  - `ts24Company lấy công ty, không có thì lấy cha của liên hệ`: `[{is_company:true,id:5,name:'Cty',vat:'0301'}]` → `{id:5,name:'Cty',vat:'0301'}`; `[{is_company:false,parent_id:[7,'Cty B'],vat:false}]` → `{id:7,name:'Cty B',vat:''}`; `[]` → `null`.
  - `TS24_EMAIL_RE`: nhận `a@b.vn`; từ chối `a@b`, `a b@c.vn`, `a@b.vn,c@d.vn`.
- [ ] **Step 2: Run** `pnpm --filter @ts24-htkh/shared test email` → FAIL (chưa có module).
- [ ] **Step 3: Implement** `email.ts` theo `Pure.js:1472-1486` và `Ts24.js:334-339`; export ở `index.ts`.
- [ ] **Step 4: Run** lại → PASS. **Commit** `feat(shared): hàm thuần gửi email TS24`.
- [ ] **Step 5: Viết script thử** `tools/set-password/src/ts24-mail-probe.ts` (chỉ chạy local, không commit). Tham số `--user <email đăng nhập web> --ticket <TICKET/… hoặc id> --to <email nội bộ>`. Lấy `CurrentUser` theo email như `tools/set-password/src/main.ts`; trong `ts24SessionService.withSession`: đọc ticket (`search_read` theo `name` hoặc `id`), tìm `res.partner` có `email =ilike <to>` (không có → dừng, **không tạo liên hệ**); in ra ticket, liên hệ, nội dung sẽ gửi; chỉ gửi khi người chạy gõ đúng `GUI`. Gửi: `message_post` trên `helpdesk.ticket` `[[ticketId]]`, kwargs `{ body: ts24MailBody('Thử gửi mail TS24-HTKH', 'Mail thử từ TS24-HTKH, vui lòng bỏ qua.'), message_type: 'comment', subtype_xmlid: 'mail.mt_comment', partner_ids: [partnerId] }`. `ts24MailBody` import bằng đường dẫn tương đối tới `packages/shared/src/ts24/email.ts` (script tạm). Lệnh chạy:
  `pnpm --filter @ts24-htkh/set-password exec tsx --env-file-if-exists=../../apps/web/.env.local --conditions=react-server src/ts24-mail-probe.ts --user … --ticket … --to …`
- [ ] **Step 6: CỔNG — dừng, hỏi người dùng.** Cần: Supabase + web local chạy, người dùng đăng nhập TS24 ở `/ts24/settings` local, chỉ định ticket nội bộ và email nội bộ, **tự chạy lệnh và gõ `GUI`**. Đạt = người dùng xác nhận mail tới hộp thư nội bộ, đúng người nhận, tiêu đề `Re: TICKET/…`, dòng đầu in đậm. Ghi kết quả (ngày, ticket, đạt/không, ghi chú; không ghi email cá nhân) vào `docs/specs/ts24.md` mục mới "Mốc 12c: thử message_post"; commit `docs(ts24): kết quả thử message_post`. **Không đạt: dừng cả mốc, báo người dùng.** Hỏi người dùng trước khi xóa script thử.

### Task 2: `ts24EmailSheetRows` + file mẫu Email

**Files:**
- Modify: `packages/shared/src/ts24/sheet.ts`, `packages/shared/src/ts24/sheet.test.ts`
- Create: `templates/ts24-email-mau.xlsx`
- Modify: test file mẫu ở `packages/xlsx-report/src/read-sheet.test.ts`

**Interfaces:**
- Consumes: `TS24_EMAIL_RE` (Task 1).
- Produces: `type Ts24EmailSheetRow = { line: number; mst: string; email: string; title: string; body: string; error: string; dup?: number }`; `ts24EmailSheetRows(matrix: string[][]): Ts24EmailSheetRow[] | { error: string }` (cùng kiểu trả của `ts24SheetRows`; bỏ dòng tiêu đề, dòng trống, quá 200 dòng → `Tối đa 200 dòng mỗi file`). Phần chung (bỏ tiêu đề, dòng trống, 200 dòng, kiểm MST) tách thành hàm nội bộ dùng cho cả hai.

- [ ] **Step 1: Write the failing tests** (lỗi theo thứ tự, nguyên văn `Pure.js:1446-1460`; MST rỗng/dài giữ câu của `ts24SheetRows`):
  - thiếu email → `Thiếu Email`; `a@b` hoặc dài > 254 → `Email không đúng định dạng`; thiếu C → `Thiếu Tiêu đề`; C 201 ký tự → `Tiêu đề tối đa 200 ký tự`; thiếu D → `Thiếu Nội dung email thông báo`; D 10 001 ký tự → `Nội dung email tối đa 10000 ký tự`.
  - email, tiêu đề được `trim`; nội dung chỉ `trim` hai đầu, giữ xuống dòng giữa.
  - trùng: dòng 3 cùng MST + email (khác hoa thường) + tiêu đề với dòng 2 hợp lệ → `dup: 2`; dòng lỗi không làm mốc trùng.
  - file mẫu: `readFirstSheet(templates/ts24-email-mau.xlsx)` dòng 1 = `['MST','Email','Tiêu đề','Nội dung email thông báo']`, dòng 2 = `['MST-VD','email@vi-du.vn','Tiêu đề ví dụ','Xóa dòng ví dụ này']`.
- [ ] **Step 2: Run** `pnpm --filter @ts24-htkh/shared test sheet` và `pnpm --filter @ts24-htkh/xlsx-report test read-sheet` → FAIL.
- [ ] **Step 3: Implement** `ts24EmailSheetRows`; tạo `templates/ts24-email-mau.xlsx` cùng cách tạo `ts24-ticket-mau.xlsx` (sheet tên `Email`, `A1:D201`, cột A định dạng text `@` tới dòng 201, độ rộng 18/32/40/80).
- [ ] **Step 4: Run** lại → PASS. **Commit** `feat(shared): kiểm dòng Excel Email thông báo`.

### Task 3: Tra khách + liên hệ, đọc Excel Email

**Files:**
- Modify: `packages/core/src/modules/ts24/ts24-ticket.service.ts` (tách tìm khách), `packages/shared/src/ts24/sheet.ts` (type)
- Create: `packages/core/src/modules/ts24/ts24-ticket-email.ts`, `packages/core/src/modules/ts24/ts24-ticket.email.test.ts`

**Interfaces:**
- Consumes: `readFirstSheet`, `ts24EmailSheetRows`, `ts24MailMatch`, `ts24Company`, `Ts24PartnerCand`.
- Produces:
  - `ts24FindPartners(call, msts: string[]): Promise<{ cands: Ts24PartnerCand[]; byVat: boolean }[]>` trong `ts24-ticket-email.ts` (chuyển nguyên thuật toán đang ở `lookup`: `vat in` một lần, rồi `name ilike` theo nhóm `TS24_PARALLEL`); fields `['name','vat','email','is_company','parent_id']`. `lookup` gọi lại hàm này, kết quả không đổi (test `lookup` hiện có phải xanh nguyên).
  - `type Ts24EmailExcelRow = Ts24EmailSheetRow & { company: { name: string; vat: string } | null; contact: string | null; newContact: boolean; lookupError: string }` (shared). `contact` = tên liên hệ có sẵn; `newContact` = sẽ tạo liên hệ mới.
  - `Ts24TicketService.readEmailExcel(actor, bytes: Uint8Array): Promise<{ rows: Ts24EmailExcelRow[] }>`.
  - `Ts24TicketService.excelEmailTemplate(actor)` → `{ fileName: 'TS24-email-mau.xlsx', bytes }` (key `ts24-email-mau`).

- [ ] **Step 1: Write the failing tests** (Odoo giả như `ts24-ticket.excel.test.ts`):
  - có liên hệ khớp email → `contact: 'Nguyễn A'`, `newContact: false`, `company` là công ty theo `ts24Company`.
  - không có liên hệ khớp, tìm theo `vat` → `newContact: true`, `lookupError: ''`.
  - chỉ khớp theo tên + không có liên hệ khớp → `lookupError: TS24_NAME_ONLY_MSG`.
  - không có khách → `lookupError: 'Không tìm thấy khách hàng có MST 0301'`.
  - dòng lỗi kiểm không tra; mỗi MST tra một lần; lỗi đọc file → `ValidationError('Không đọc được file Excel, vui lòng kiểm tra lại')`; không có dòng → `File không có dòng dữ liệu`.
  - quyền: tài khoản không có `ts24.use` bị `ForbiddenError` trước khi đọc file; tài khoản có quyền đọc được.
- [ ] **Step 2: Run** `pnpm --filter @ts24-htkh/core test ts24-ticket` → FAIL.
- [ ] **Step 3: Implement**; `readEmailExcel` theo khuôn `ts24ReadExcel` của 12b.
- [ ] **Step 4: Run** lại (cả test `lookup` cũ) → PASS. **Commit** `feat(core): đọc Excel Email thông báo, tra khách và liên hệ`.

### Task 4: `createEmail` — liên hệ, ticket, gửi mail, đóng, nhật ký

**Files:**
- Modify: `packages/core/src/modules/ts24/ts24-ticket-email.ts`, `ts24-ticket.service.ts` (method mỏng + dep `audit`), `packages/core/src/container.ts`, `packages/db/src/repositories/audit-log.repository.ts` (thêm action), `packages/shared/src/ts24/email.ts` (schema)
- Test: `packages/core/src/modules/ts24/ts24-ticket.email.test.ts`

**Interfaces:**
- Produces:
  - `ts24CreateEmailSchema` (shared): `{ mst: 1–50, email: trim, ≤254, TS24_EMAIL_RE ('Email không đúng định dạng'), title: 1–200, mailBody: 1–10000, ticketType, tag, team: ts24Pick; teamHead, user, subject, category, subCategory: pickOrNull; draft: { kenh1, kenh2, phanLoai: ≤100, count: z.literal(1) } }`; type `Ts24CreateEmailInput`.
  - `Ts24TicketService.createEmail(actor, input): Promise<{ odooId: number; name: string; warning: string; closed: boolean; mailed: boolean | null; contactCreated: boolean }>`.
  - `AuditAction` thêm `'ts24.mail_send'`; ghi `{ actorId, action: 'ts24.mail_send', targetId: actor.id, detail: { ticket: name || odooId, result: 'sent' | 'unknown' } }`. Không ghi nội dung mail, không ghi email người nhận.
  - Dep mới `audit: AuditStore` (`unit-of-work.ts`) cho `Ts24TicketService`; container truyền `new AuditLogRepository(sql)`.

Thứ tự trong `withSession` (bản cũ `Ts24.js:343-359, 394-482`):
1. Liên hệ: `ts24FindPartners([mst])`; không có → `ValidationError('Không tìm thấy khách hàng có MST ' + mst)`; `ts24MailMatch` → dùng; không khớp và `!byVat` → `ValidationError(TS24_NAME_ONLY_MSG)`; có công ty → tìm lại `[['email','ilike',to], '|', ['id','=',co.id], ['parent_id','=',co.id]]` limit 20 rồi `ts24MailMatch`; vẫn không → `res.partner.create { name: to, email: to, is_company: false, parent_id: co?.id || false, vat: co?.vat || cands[0].vat || false }`, `contactCreated = true`.
2. Ticket: như `create` (`email_subject: title`, `description: ''`, `state: 'staff_replied'`, `partner_id` = liên hệ, `email` = to); `Ts24ConnError` → `Ts24UnknownError`. Ghi DB `kind: 'email'`, `kenh: 'C'`, `noiDung: title`, `draft`. Đọc tên. Tách phần tạo + ghi DB + đọc tên của `create` thành hàm dùng chung, không chép.
3. Từ đây **không ném lỗi nào** (kể cả `Ts24AuthError`). `message_post` `[[odooId]]` kwargs `{ body: ts24MailBody(title, mailBody), message_type: 'comment', subtype_xmlid: 'mail.mt_comment', partner_ids: [partnerId] }`: thành công → `mailed = true`, audit `sent`; `Ts24ConnError` → `mailed = null`, warning `Đã tạo ticket ${nm}. ${TS24_MAIL_UNSURE_MSG}`, audit `unknown`; lỗi khác → `mailed = false`, warning `Đã tạo ticket ${nm} nhưng chưa gửi được mail: ${msg}`. Lỗi ghi audit bỏ qua.
4. Chỉ khi `mailed === true`: `writeClose`; lỗi → warning `Đã tạo ticket ${nm} nhưng chưa đóng được: ${msg}`. (`nm = name || 'id ' + odooId`; warnings nối bằng `' '` như bản cũ.)

- [ ] **Step 1: Write the failing tests**:
  - `liên hệ có sẵn`: không gọi `res.partner.create`; `partner_id` của ticket là liên hệ; `message_post` đúng kwargs; `closed: true`, `mailed: true`, `contactCreated: false`; audit 1 lần `sent`.
  - `liên hệ mới`: tìm lại trong công ty trước; không thấy → `create` đúng giá trị; `contactCreated: true`. Tìm lại thấy → không `create` (Review Focus 4).
  - `chỉ khớp tên` → `ValidationError(TS24_NAME_ONLY_MSG)`, không tạo ticket.
  - `mất kết nối khi tạo ticket` → `Ts24UnknownError`; không `message_post`.
  - `mất kết nối khi gửi mail` → `mailed: null`, không `write` đóng, warning chứa `TS24_MAIL_UNSURE_MSG`, audit `unknown`.
  - `hết phiên khi gửi mail` (`Ts24AuthError`) → không ném; `mailed: false`, warning `… nhưng chưa gửi được mail: Phiên TS24 đã hết hạn, vui lòng đăng nhập lại`; phiên không bị xóa.
  - `đóng lỗi` → `closed: false`, `mailed: true`, warning `Đã tạo ticket TICKET/9 nhưng chưa đóng được: …`.
  - DB ghi `kind: 'email'`, `kenh: 'C'`, `noiDung` = tiêu đề.
  - schema: email `a@b` → lỗi `Email không đúng định dạng`; `draft.count: 2` bị từ chối.
  - quyền: bị chặn → `ForbiddenError`, không gọi Odoo.
- [ ] **Step 2: Run** `pnpm --filter @ts24-htkh/core test ts24-ticket` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm --filter @ts24-htkh/core test` và `pnpm --filter @ts24-htkh/db typecheck` → PASS. **Commit** `feat(core): gửi email thông báo TS24 qua message_post`.

### Task 5: Route API + api-client

**Files:**
- Create: `apps/web/src/app/api/v1/ts24/excel/email/route.ts` (+ test), `apps/web/src/app/api/v1/ts24/excel/email/template/route.ts` (+ test), `apps/web/src/app/api/v1/ts24/emails/route.ts` (+ test)
- Modify: `apps/web/next.config.ts` (`'/api/v1/ts24/excel/email/template': ['../../templates/ts24-email-mau.xlsx']`), `apps/web/src/lib/api-client.ts`

**Interfaces:**
- Produces: `POST /ts24/excel/email` (body nhị phân, `maxDuration = 60`, sai Content-Type → `Chỉ nhận file Excel .xlsx`, như route `excel/ticket`) → `{ rows }`; `GET /ts24/excel/email/template`; `POST /ts24/emails` (`parseVi(ts24CreateEmailSchema)`) → kết quả `createEmail`. api-client: `ts24.excelEmail(file): Promise<Ts24EmailExcelRow[]>`, `ts24.excelEmailTemplate(): Promise<{ blob; fileName }>`, `ts24.sendEmail(input: Ts24CreateEmailInput)`.

- [ ] **Step 1: Write the failing tests** theo khuôn test route `excel/ticket` và `tickets`: chưa đăng nhập → 401; body sai → 400 với câu tiếng Việt; gọi đúng service với dữ liệu đã parse.
- [ ] **Step 2: Run** `pnpm --filter @ts24-htkh/web test api/v1/ts24` → FAIL.
- [ ] **Step 3: Implement** (route mỏng, chép khuôn route `excel/ticket`; `excelEmailTemplate` dùng chung phần đọc `content-disposition` với `excelTicketTemplate`, không chép).
- [ ] **Step 4: Run** → PASS; `pnpm depcruise` sạch. **Commit** `feat(web): API Email thông báo từ Excel`.

### Task 6: Hook `useEmailBatch` + chữ trạng thái

**Files:**
- Create: `apps/web/src/features/ts24/email/useEmailBatch.ts`, `email-status.ts` (+ test mỗi file)
- Modify: `apps/web/src/features/ts24/images/ticket-batch.ts` (`BatchResult` thêm `mailed?: boolean | null; contactCreated?: boolean`)

**Interfaces:**
- Consumes: `runTicketBatch`, `useLoginPrompt`, `api-client` (Task 5).
- Produces: `type EmailRow = BatchItem & Ts24EmailExcelRow`; `emailStatus(r: EmailRow): { text: string; tone: ExcelTone }`; `emailSummary(x: number, m: number, z: number, y: number, left: number): string`; `useEmailBatch({ addRows, onAuth })` → `{ rows, phase, progress, summary, error, load, start({ template, ticketType, tag }), clear, stop }` (khuôn `useExcelBatch`).

Chữ nguyên văn (`Ts24.html:667-669, 764-776, 824-825`):
- `wait`: `Chờ` hoặc `Chờ — Trùng dòng ${dup}`; `run`: `Đang tạo…`; `err`: `✗ ${error || lookupError}`.
- `unknown` (request mất): `? ${TS24_MAIL_UNSURE_MSG} (có thể đã tạo ticket)`.
- `ok`: `w` = warning bỏ `Đã tạo ticket ${nm} nhưng ` (thay bằng `đã tạo nhưng ` khi chưa gửi mail), bỏ `Đã tạo ticket ${nm}. `, `Đã đóng ticket ${nm} ` → `đã đóng `. Text = `${dấu} ${contactCreated ? 'Đã tạo liên hệ, ' : ''}${name || 'Đã tạo'}${mailed ? ' đã gửi mail' + (closed ? ', đã đóng' : '') : ''}${w ? ' — ' + w : ''}${mailed ? '' : '; chưa thêm dòng nháp'}`; `dấu` = `?` khi `mailed === null` (tone `unknown`), còn lại `✓`; tone `ok` chỉ khi `mailed && closed && !warning`, còn lại `warn`.
- Tổng kết: `Đã tạo ${x} ticket, đã gửi mail ${m}, đã đóng ${z}; lỗi ${y} dòng${left ? `; còn ${left} dòng chờ` : ''}.` (`y` gồm dòng `err`/`unknown` chưa báo, như `useExcelBatch`).

- [ ] **Step 1: Write the failing tests**:
  - `emailStatus` cho từng trường hợp trên, gồm `mailed: null` → bắt đầu bằng `? `, có `TS24_MAIL_UNSURE_MSG` và `; chưa thêm dòng nháp`.
  - `start` gửi tuần tự: hai dòng, request thứ hai chỉ bắt đầu sau khi request đầu xong.
  - payload `sendEmail` = `{ mst, email, title, mailBody: body, ticketType, tag, team…, draft: { ...ts24KenhRows(tt.name, tag.name, 'C'), count: 1 } }`.
  - `addRows(ts24DraftRows(name, kenh, title, 1))` chỉ khi `mailed === true`.
  - request mất (`TypeError`) → `unknown`, không gửi lại; `TS24_AUTH` → chờ `onAuth`, chạy lại đúng dòng đó.
- [ ] **Step 2: Run** `pnpm --filter @ts24-htkh/web test features/ts24/email` → FAIL.
- [ ] **Step 3: Implement** (`runTicketBatch` với `parallel: 1`).
- [ ] **Step 4: Run** → PASS. **Commit** `feat(web): chạy lô Email thông báo tuần tự`.

### Task 7: Màn `/ts24/email`

**Files:**
- Create: `apps/web/src/features/ts24/email/Ts24EmailScreen.tsx`, `EmailTable.tsx`, `EmailDialogs.tsx` (+ `Ts24EmailScreen.test.tsx`)
- Modify: `apps/web/src/app/(pages)/(app)/ts24/email/page.tsx`

**Interfaces:**
- Consumes: `useEmailBatch`, `emailStatus` (Task 6); dùng lại `ExcelDropZone`, `TemplateSummary` (kind `email`), `OdooSelect`, `TemplateField`, `Ts24LoginDialog`, `useLoginPrompt`, `useLeaveGuard`, `saveBlob`, `ts24EffectiveTemplate('email', …)`. Bố cục theo `Ts24TicketScreen` và mẫu ④; không có `Ngày áp dụng`, `Dòng nháp mỗi ticket`.

Chữ nguyên văn:
- Tiêu đề `Gửi email thông báo từ Excel`; mô tả: `Mỗi dòng tạo 1 ticket trên TS24, gửi mail thông báo cho khách, đóng ticket và thêm 1 dòng nháp vào Báo cáo. Sheet đầu tiên, dòng 1 là tiêu đề; cột A MST, B Email nhận, C Tiêu đề (tối đa 200 ký tự), D Nội dung email thông báo (tối đa 10000 ký tự); tối đa 200 dòng. Email chưa có trong liên hệ của MST trên TS24 thì web tạo liên hệ mới (tên là email) thuộc công ty có MST đó. Tiêu đề mail khách nhận do TS24 đặt (Re: TICKET/…); Tiêu đề trong file là tiêu đề ticket và dòng đầu in đậm của mail.`
- Template chưa đủ (thiếu Ticket Type, Team hoặc Tags): `Vui lòng lưu Template Email thông báo (Ticket Type, Team, Tags) trước khi gửi email` + nút `Sửa template` tới `/ts24/settings?tab=email`. Bấm gửi khi trống: `Vui lòng chọn Ticket Type`, `Vui lòng chọn Tags`.
- Bảng: `Dòng · MST · Khách · Email nhận · Tiêu đề · Nội dung · Trạng thái`. Khách = `${company.name} - ${company.vat || mst}`. Dưới email: `Liên hệ có sẵn: ${contact}` hoặc `Sẽ tạo liên hệ mới`. Nội dung > 80 ký tự: hiện 80 ký tự + `…`, là nút bấm xem đủ / thu gọn (`aria-expanded`). Dưới 768px: thẻ từng dòng.
- Nút `Tạo và gửi ${n} email`. Hộp xác nhận: tiêu đề `Gửi email thông báo`, nút `Tạo và gửi ${n} email`, nội dung:
  `${n} khách sẽ nhận mail (mỗi khách 2 mail: mail khởi tạo ticket và mail thông báo). Mail đã gửi không thu hồi được. Ticket sẽ được đóng sau khi gửi.\nTiêu đề mail khách nhận do TS24 đặt: Re: TICKET/…; Tiêu đề trong file là tiêu đề ticket và dòng đầu in đậm của mail.\nMỗi ticket thêm 1 dòng nháp vào Báo cáo.` + (`fresh` > 0: `\nSẽ tạo ${fresh} liên hệ mới trên TS24 (tên là email, thuộc công ty có MST đó).`) + (có trùng: `\n\nTrùng MST, Email và Tiêu đề trong file (vẫn gửi):\nDòng ${dòng} (trùng dòng ${dup}), …`). `fresh` = số cặp MST + email (thường) khác nhau có `newContact`.
- `Tải file mẫu` lỗi: `Không tạo được file mẫu, vui lòng thử lại`.

- [ ] **Step 1: Write the failing tests** (khuôn `Ts24TicketScreen.test.tsx`): đủ chữ tiêu đề và mô tả; thiếu Template → câu chặn, không có nút gửi; bảng hiện `Liên hệ có sẵn: …` / `Sẽ tạo liên hệ mới`; nội dung dài bấm mở/thu; hộp xác nhận đúng nguyên văn (có dòng `Sẽ tạo 1 liên hệ mới…` và dòng trùng); hủy hộp thì không gửi.
- [ ] **Step 2: Run** `pnpm --filter @ts24-htkh/web test Ts24EmailScreen` → FAIL.
- [ ] **Step 3: Implement**; trang `email/page.tsx` dùng `Ts24EmailScreen`.
- [ ] **Step 4: Run** → PASS. **Commit** `feat(web): màn Email thông báo từ Excel`.
- [ ] **Step 5: Chụp** web desktop và 375px (dữ liệu giả, không gửi TS24 thật), gửi người dùng duyệt. Chưa duyệt thì chưa sang Task 8.

### Task 8: Tài liệu, kiểm toàn repo, chạy thử thật

**Files:**
- Modify: `docs/architecture.md` (đoạn "Email thông báo từ Excel (Mốc 12c)", bỏ chữ trang giữ chỗ `email`), `docs/specs/ts24.md` (mục "Mốc 12c": route, luật liên hệ, `mailed`, audit)

- [ ] **Step 1:** Viết tài liệu. **Commit** `docs: Mốc 12c Email thông báo từ Excel`.
- [ ] **Step 2: Run** `pnpm turbo lint typecheck test`, `pnpm depcruise`, `graphify update .` → sạch.
- [ ] **Step 3: Chạy thử thật — chỉ khi người dùng đồng ý**, file 1 dòng tới email nội bộ do người dùng chỉ định; người dùng xác nhận mail tới, ticket đã đóng, dòng nháp có trong Báo cáo.
- [ ] **Step 4:** Review cả nhánh bằng subagent; lỗi Critical/Important: test fail trước rồi sửa.
- [ ] Báo chưa kiểm: Tauri, staging (`outputFileTracingIncludes` file mẫu Email trên Vercel).
