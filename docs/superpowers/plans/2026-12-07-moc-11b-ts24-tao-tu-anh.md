# Mốc 11b: Tạo ticket TS24 từ ảnh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dùng kéo thả 50–150 ảnh tên `MST-C|PI-Nội dung.jpg` vào trang `/ts24/images`, xem trước khách hàng, rồi tạo hàng loạt ticket Odoo (mỗi ảnh một ticket, đính ảnh và log note), đóng ticket cuối lô và thêm dòng nháp vào Báo cáo KPI.

**Architecture:**
- Trình duyệt chia việc (spec mục 3, phương án A): mỗi ảnh một request `POST /api/v1/ts24/tickets`, tối đa `TS24_PARALLEL` request cùng lúc, tự hạ tải khi timeout/5xx. Server không giữ hàng đợi.
- `Ts24TicketService` (`packages/core/src/modules/ts24/`) gọi Odoo qua `Ts24SessionService.withSession` và `OdooClient.callKw` có sẵn từ 11a; ghi bảng mới `ts24_ticket` ngay sau `create` thành công.
- Quy tắc thuần chép từ code cũ (tên ảnh, kênh, dấu thời gian, log note, dòng nháp, chọn khách) ở `packages/shared/src/ts24/ticket.ts`.

**Tech Stack:** TypeScript strict, zod, postgres.js, Supabase migrations, Next.js route handlers, React, vitest, canvas trình duyệt.

**Spec:** `docs/superpowers/specs/2026-12-07-moc-11-ket-noi-ts24-design.md` (đã duyệt; mục 5.3–5.6, 6.2, 6.3, 7, 8, 9 phần 11b). Mockup: `docs/superpowers/specs/2026-12-07-moc-11-ts24-mockup.html` (mục 2). Spec nghiệp vụ: `docs/specs/ts24.md`. Nguồn quy tắc cũ (chỉ đọc): `D:\Downloads\AI\HTKH-KPI\app\src\Ts24.js` L258–L483 (`ts24CreateArgs_`, `ts24Partner_`, `ts24FindPartner_`, `ts24Lookup_`, `ts24Create_`), L535–L595 (đóng); `Pure.js` L1371–L1432; `ui/Ts24.html` L419–L520 (luồng ảnh); test `app/tests/ts24-pure.test.js` L14–L108, `app/tests/ts24-server.test.js` L449–L568. Code cũ là chuẩn khi khác spec (spec mục 9).

## Global Constraints

- Nhánh `feat/moc-11b-ts24-tao-tu-anh` (đã tạo từ `main` baa5957, có commit plan). Conventional Commits, scope là package. Mỗi task một commit, message như ghi ở task. Không push `main`.
- Không sửa, không commit gì trong `D:\Downloads\AI\HTKH-KPI`. Không thêm dependency. `pnpm depcruise` sạch.
- **Không bao giờ tự gửi lại `helpdesk.ticket.create`.** Lỗi mạng/timeout sau khi đã gửi `create` → lỗi `TS24_UNKNOWN` (HTTP 502) với thông báo nguyên văn `Không rõ ticket đã được tạo hay chưa — kiểm tra trên TS24 trước khi tạo lại` (bản cũ `Config.js:61`). Dòng đó hiện `?` và không bao giờ được gửi lại trong lô.
- Ticket đã có trên Odoo thì mọi lỗi sau đó (đọc tên, đính ảnh, log note, kể cả hết phiên) chỉ là `warning`, không đổi thành lỗi, không trả `TS24_AUTH` (bản cũ `Ts24.js:410`, test `ts24-server.test.js:542`).
- Lỗi phiên `TS24_AUTH` trước `create` → ảnh chưa được tạo, gửi lại an toàn sau khi đăng nhập lại.
- Lệnh Odoo chỉ trong danh sách cố định: `res.partner.search_read`, `helpdesk.ticket.create`, `helpdesk.ticket.read`, `ir.attachment.create`, `mail.message.create`, `helpdesk.ticket.write`. Không gọi model/method tùy ý.
- Hằng số (`packages/shared/src/ts24/ticket.ts`): `TS24_PARALLEL = 4` (chốt lại ở Task 1 sau khi đo), `TS24_CLOSE_BATCH = 50`, `TS24_LOOKUP_MAX = 200`, `TS24_IMAGE_MAX_SIDE = 1600`, `TS24_IMAGE_MAX_B64 = 4_000_000` (ký tự base64, dưới giới hạn body 4.5 MB của Vercel), file gốc tối đa 5 MB (`Ts24.html:444`).
- Timeout Odoo giữ mặc định 30 000 ms của `OdooClient`; route `export const maxDuration = 60`.
- Câu chữ giao diện nguyên văn (spec 6.2, 6.3):
  - Xác nhận tạo: `Tạo N ticket, Odoo gửi email cho khách, không thu hồi được.`
  - Dải nhắc: `Đang tạo ticket – giữ tab này mở` + `X/Y` + `N chạy cùng lúc`.
  - Rời trang trong app: `Đang tạo X/Y ticket. Rời trang sẽ dừng các ảnh chưa gửi; ticket đang gửi dở có thể đã được tạo. Vẫn rời?`
  - Tóm tắt: `Đã tạo X (đã đóng Z), thêm K dòng nháp vào Báo cáo; lỗi Y`.
  - Trạng thái dòng: `✓ TICKET/…` (thêm ` · đã đóng` sau khi đóng), `⟳ đang gửi`, `? Không rõ đã tạo chưa – kiểm tra trên TS24`, `✗ <lỗi>`, `Chờ`.
- Quyền: mọi route `requireUser()` rồi Policy `ts24.use` trong service. Chỉ đóng ticket có trong `ts24_ticket` của chính mình.
- Ảnh tên sai, không phải jpg/jpeg/png, hoặc > 5 MB: `✗` ngay ở bước xem trước, không gửi.
- Không ghi `audit_log` khi tạo ticket (bảng `ts24_ticket` là vết). Không đụng `kpi_report`: dòng nháp chỉ vào localStorage qua `useKpiDraft`.

## Review Focus

1. **Lỗi mạng đúng lúc `create`** → dòng `?`, không gửi lại, không tính vào "đã tạo"; lô chạy tiếp ảnh khác. (Test: Task 4 `create: conn error during create gives TS24_UNKNOWN and no retry`; Task 7 `unknown is never re-queued`.)
2. **Hết phiên giữa lô với nhiều request đang bay** → request đang chạy chạy nốt, ảnh nhận `TS24_AUTH` quay lại `Chờ`, hộp đăng nhập mở đúng một lần, đăng nhập xong chạy tiếp; đóng hộp thì lô dừng, ảnh còn lại giữ `Chờ`. (Task 7 `auth pauses once and resumes`.)
3. **Cùng MST ở nhiều ảnh / MST 13 số** → tra một lần, các ảnh cùng khách; `0101234567001` tra như `0101234567-001`. (Task 2, Task 4.)
4. **Đóng ticket thất bại hoặc phiên hết lúc đóng** → ticket vẫn `✓` không có ` · đã đóng`, tóm tắt đếm Z theo kết quả `write` thành công; dòng nháp vẫn được thêm. (Task 5, Task 8.)
5. **Bấm Tạo hai lần / thêm ảnh khi đang chạy** → nút Tạo và vùng thả khóa khi chạy; ảnh đã `✓`/`?` không bao giờ vào lô sau. (Task 8 `locked while running`.)

---

### Task 1: Đo độ trễ TS24 và chốt số chạy cùng lúc

Cần người dùng: đăng nhập web local và đăng nhập TS24 thật trên `/ts24/settings` trong browser pane. Chỉ lệnh đọc, không tạo gì trên Odoo.

**Files:**
- Modify: `docs/specs/ts24.md` (thêm mục `## Hiệu năng`)

- [ ] **Step 1:** Chạy web local (`pnpm turbo dev --filter=@ts24-htkh/web`), nhờ người dùng đăng nhập web và TS24.
- [ ] **Step 2:** Trong browser pane, `javascript_tool` gọi `fetch('/api/v1/ts24/search?field=tag&q=Hỗ')` theo đợt 1, 2, 4, 6 request song song, mỗi mức 3 lần; ghi thời gian từng request, cả đợt, số lỗi.
- [ ] **Step 3:** Chọn `TS24_PARALLEL` = mức cao nhất mà thời gian một request không tăng quá 1,5 lần so với mức 1 và không lỗi; ghi bảng số vào `docs/specs/ts24.md` kèm ước lượng 150 ảnh. Báo người dùng con số trước khi tiếp.
- [ ] **Step 4:** Commit: `docs: đo độ trễ TS24 và chốt số chạy cùng lúc`

### Task 2: Quy tắc thuần tạo ticket ở shared

**Files:**
- Create: `packages/shared/src/ts24/ticket.ts`, `packages/shared/src/ts24/ticket.test.ts`
- Modify: `packages/shared/src/index.ts` (export)

**Interfaces:**
- Consumes: `Ts24Pick`, `ts24Title`, `ts24Abbrev` sẵn có ở `packages/shared/src/ts24/template.ts`.
- Produces:
  - Hằng số ở Global Constraints.
  - `parseTs24ImageName(fileName: string | null): { ok: true; mst: string; kenhCode: 'C' | 'PI'; noiDung: string } | { ok: false; error: string }` — lỗi nguyên văn `Tên ảnh phải có dạng MST-C|PI-Nội dung.jpg (jpg, jpeg, png)`.
  - `ts24KenhRows(ticketTypeName: string, tagName: string, kenhCode: 'C' | 'PI'): { kenh1: string; kenh2: string; phanLoai: string }`
  - `ts24Stamp(dateKey: string, timeMs: number): string` (giờ theo `Asia/Ho_Chi_Minh`, không theo múi giờ máy).
  - `fillTs24LogNote(template: string, vars: Partial<Record<'hoTen'|'nhom'|'noiDung'|'hinhThuc'|'tiepNhan'|'hoanTat', string>>): string` — trả **văn bản thuần** đã điền (không escape).
  - `ts24NoteHtml(text: string): string` — escape `& < > " '` rồi `\r?\n` → `<br>`. Server dùng hàm này; `ts24NoteHtml(fillTs24LogNote(t, v))` phải bằng kết quả `fillTs24LogNote` của bản cũ cho cùng đầu vào.
  - `ts24DraftRows(ticketName: string, kenhRows: { kenh1: string; kenh2: string; phanLoai: string }, noiDung: string): { ticket: string; kenh: string; phanLoai: string; noiDung: string }[]` (luôn 2 dòng kenh1, kenh2).
  - `ts24MstQuery(mst: string): string` — 13 chữ số → `0101234567-001`, khác giữ nguyên (`Ts24.js:323`).
  - `ts24PickPartner<T>(candidates: T[]): T | null` — phần tử thứ 2 nếu ≥ 2, thứ 1 nếu 1, `null` nếu 0 (`Ts24.js:330`).
  - zod: `ts24LookupSchema = { msts: string(trim, 1..50)[], 1..TS24_LOOKUP_MAX }`; `ts24CreateTicketSchema` (field ở Task 4); `ts24CloseSchema = { ids: int>0 [], 1..TS24_CLOSE_BATCH }`.

- [ ] **Step 1: Viết test** chép nguyên giá trị từ `ts24-pure.test.js` L14–L108: `parseTs24ImageName valid/invalid` (cả 8 tên sai), `ts24KenhRows` (mọi assert, bỏ phần `C.KENH`), `ts24Stamp('20261110', Date.UTC(2026,10,10,2,16))` → `'20261110- 09:16'`, 5 trường hợp `fillTs24LogNote` cũ qua `ts24NoteHtml(fillTs24LogNote(...))`, `ts24DraftRows` 2 dòng đúng `kenh1`,`kenh2`. Thêm: `ts24MstQuery('0101234567001') === '0101234567-001'`, `ts24MstQuery('0101234567') === '0101234567'`; `ts24PickPartner([]) === null`, `([a]) === a`, `([a,b,c]) === b`; schema lookup từ chối 201 MST và MST 51 ký tự; close từ chối 51 id và id `0`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/shared test` → FAIL (chưa có module).
- [ ] **Step 3:** Viết `ticket.ts` theo các chữ ký trên.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** Commit: `feat(shared): quy tắc thuần tạo ticket TS24 từ ảnh`

### Task 3: Bảng `ts24_ticket` và repository

**Files:**
- Create: `supabase/migrations/<timestamp>_ts24_ticket.sql` (qua `pnpm supabase migration new ts24_ticket`), `packages/db/src/repositories/ts24-ticket.repository.ts`
- Modify: `packages/db/src/repositories/ts24.repository.db.test.ts`, `packages/db/src/index.ts`, `packages/core/src/unit-of-work.ts` (interface `Ts24TicketStore`), type sinh lại (`pnpm --filter @ts24-htkh/db gen:types`)

**Interfaces:**
- Bảng: `id bigint generated always as identity primary key`, `user_id uuid not null references app_user(id) on delete cascade`, `odoo_id integer not null unique`, `name text not null default ''`, `mst text not null`, `kenh text not null check (kenh in ('C','PI'))`, `title text not null`, `kind text not null default 'image' check (kind in ('image','excel','email'))`, `status text not null default 'created' check (status in ('created','closed'))`, `created_at timestamptz not null default now()`, `closed_at timestamptz`. Index `(user_id, created_at desc)`. Quyền và RLS theo mẫu `ts24_session` trong `20261207054257_ts24.sql` (role `ts24_app`; select, insert, update; không delete; revoke anon, authenticated).
- Produces `Ts24TicketStore`:
  - `insert(row: { userId: string; odooId: number; mst: string; kenh: 'C' | 'PI'; title: string; kind: 'image' }): Promise<void>`
  - `setName(userId: string, odooId: number, name: string): Promise<void>`
  - `ownedOpen(userId: string, odooIds: number[]): Promise<number[]>` — id thuộc người đó và `status='created'`.
  - `markClosed(userId: string, odooIds: number[]): Promise<void>` — `status='closed', closed_at=now()`.

- [ ] **Step 1:** Test DB: insert rồi `ownedOpen` của người khác trả `[]`; `markClosed` đổi trạng thái và `ownedOpen` không còn id đó; `setName` lưu tên; insert trùng `odoo_id` lỗi.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/db test:db` → FAIL.
- [ ] **Step 3:** Migration + repository + gen types.
- [ ] **Step 4:** `pnpm supabase db reset` chạy được; `test:db` PASS; `pnpm check:rls` sạch.
- [ ] **Step 5:** Commit: `feat(db): bảng ts24_ticket lưu ticket tạo từ web`

### Task 4: `Ts24TicketService.lookup` và `create`

**Files:**
- Create: `packages/core/src/modules/ts24/ts24-ticket.service.ts`, `ts24-ticket.service.test.ts`
- Modify: `packages/core/src/errors.ts` (`Ts24UnknownError`), `packages/core/src/integrations/ts24/odoo-client.ts` (+test) để lỗi mạng/timeout là `Ts24ConnError extends Ts24Error` (vẫn mã `TS24`, 502, cùng thông báo), `packages/core/src/container.ts`

**Interfaces:**
- Consumes: `Ts24SessionService.withSession(actor, (sid, row) => …)` (`row.odoo_uid` cho `close_by`), `OdooClient.callKw`, `Ts24TicketStore`, hàm thuần Task 2.
- Produces:
  - `lookup(actor, msts: string[]): Promise<{ items: { mst: string; partner: { id: number; name: string; vat: string; email: string } | null; error: string }[] }>` — MST trùng gộp một. Một lệnh `res.partner.search_read [[['vat','in', queries]]] {fields:['name','vat','email'], limit: 20 * n}`, nhóm theo `vat` giữ thứ tự Odoo trả; MST không ai có `vat` đó thì `name ilike` từng MST (song song, `limit: 20`). Chọn bằng `ts24PickPartner`. Không thấy: `error = 'Không tìm thấy khách hàng có MST ' + mst`.
  - `create(actor, input: Ts24CreateTicketInput): Promise<{ odooId: number; name: string; warning: string }>` với `ts24CreateTicketSchema = { partnerId: int>0, mst: 1..50, kenhCode: 'C'|'PI', title: 1..200, noiDung: 1..2000, logNote: 0..8000 (văn bản thuần), ticketType, tag, team: Ts24Pick (bắt buộc), teamHead, user, subject, category, subCategory: Ts24Pick | null, image: { name: 1..200, mimeType: 'image/jpeg'|'image/png', base64: /^[A-Za-z0-9+/]+={0,2}$/ và ≤ TS24_IMAGE_MAX_B64 } | null }`.
  - Thứ tự trong `create` (một `withSession`):
    1. `res.partner.search_read [[['id','=',partnerId]]] {fields:['email'], limit:1}`; rỗng → `ValidationError('Không tìm thấy khách hàng đã chọn trên TS24')`.
    2. `helpdesk.ticket.create` với đúng field của `Ts24.js:400-403` (`email_subject`, `ticket_type`, `team_id`, `team_head`, `user_id`, `subject_id`, `category_id`, `sub_category_id`, `tag_ids: [[6,0,[tag.id]]]`, `partner_id`, `email`, `description: noiDung`, `state: 'staff_replied'`; pick null → `false`). `Ts24ConnError` ở bước này → `Ts24UnknownError`. Lỗi khác ném nguyên.
    3. `ts24Tickets.insert(...)` ngay; lỗi ghi DB → `warning` có tên/id ticket, không ném.
    4. Song song: `helpdesk.ticket.read [[id]] {fields:['name']}` (→ `setName`) và, nếu có ảnh hoặc logNote: `ir.attachment.create` (name, datas, mimetype, `res_model:'helpdesk.ticket'`, `res_id`) rồi `mail.message.create {model:'helpdesk.ticket', res_id, body: ts24NoteHtml(logNote), message_type:'comment', subtype_id:2, attachment_ids:[[6,0,[attId]]]}` (đúng `Ts24.js:457-466`, bỏ `author_id`: Odoo mặc định tác giả là partner của người đang đăng nhập phiên, nên không cần lưu partner id. Task 9 Step 1 kiểm tác giả log note đúng người).
    5. Mọi lỗi sau bước 2 (kể cả `Ts24AuthError`) → `warning = 'Đã tạo ticket nhưng lỗi khi đính ảnh / ghi log note: ' + message`, không ném, và **không để `withSession` xóa phiên** (bắt lỗi bên trong `fn`).

- [ ] **Step 1: Viết test** với `fetch` giả theo mẫu test 11a:
  - `odoo-client: network error and timeout give Ts24ConnError`.
  - `lookup: one vat-in call for all MSTs, name ilike only for missing ones, duplicate MST looked up once, 13-digit MST queried as 10-3`.
  - `lookup: picks the 2nd of several matches`.
  - `create: sends the legacy create fields, inserts ts24_ticket before reading name, returns name`.
  - `create: conn error during create gives TS24_UNKNOWN and no retry` (đúng 1 lần gọi `create`).
  - `create: TS24_AUTH before create is thrown (image safe to resend)`.
  - `create: session expiring after create still returns the ticket with a warning and keeps the session row`.
  - `create: unknown partner creates nothing`.
  - `create: log note is HTML-escaped on the server`.
  - `create: actor without ts24.use is forbidden` và `allowed actor passes`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/core test` → FAIL.
- [ ] **Step 3:** Code `Ts24ConnError`, `Ts24UnknownError` (`'TS24_UNKNOWN'`, 502), service, nối container.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** Commit: `feat(core): tra khách theo MST và tạo ticket TS24 từ ảnh`

### Task 5: `Ts24TicketService.close`

**Files:**
- Modify: `ts24-ticket.service.ts`, `ts24-ticket.service.test.ts`

**Interfaces:**
- Produces `close(actor, ids: number[]): Promise<{ closed: number[]; names: Record<number, string> }>`:
  1. `owned = ts24Tickets.ownedOpen(actor.id, ids)`; rỗng → `{ closed: [], names: {} }`.
  2. Một lệnh `helpdesk.ticket.write [owned, {close_by: row.odoo_uid, stage_id: 1}]` (`Ts24.js:536`). Thành công → `markClosed(owned)`, `closed = owned`.
  3. Một lệnh `helpdesk.ticket.read [owned] {fields:['name']}` → `names`, `setName` cho tên còn rỗng. Lỗi đọc tên bỏ qua.
  - Lỗi ở bước 2 ném như thường (`TS24_AUTH` hợp lệ ở đây vì chưa đổi gì).

- [ ] **Step 1: Test:** `close: one write for many ids with close_by = odoo uid and stage 1`; `close: ids of another user are ignored`; `close: already closed ids are skipped`; `close: write failure marks nothing closed`.
- [ ] **Step 2:** FAIL. **Step 3:** code. **Step 4:** PASS.
- [ ] **Step 5:** Commit: `feat(core): đóng ticket TS24 theo lô`

### Task 6: Route API và api-client

**Files:**
- Create: `apps/web/src/app/api/v1/ts24/partners/lookup/route.ts`, `apps/web/src/app/api/v1/ts24/tickets/route.ts`, `apps/web/src/app/api/v1/ts24/tickets/close/route.ts` (+ test route theo mẫu route ts24 sẵn có)
- Modify: `apps/web/src/lib/api-client.ts` (`ts24.lookup(msts)`, `ts24.createTicket(input)`, `ts24.closeTickets(ids)`)

**Interfaces:**
- Cả ba `POST`, `maxDuration = 60`, mẫu như `ts24/search/route.ts`: `requireUser()` → `parseVi(schema, await readJson(req))` → service. Trả: lookup → `{ items }`; tickets → `{ odooId, name, warning }`; close → `{ closed, names }`.

- [ ] **Step 1:** Test route: thiếu phiên web → 401; body sai (201 MST, base64 sai) → 400 tiếng Việt; `TS24_UNKNOWN` ra JSON mã `TS24_UNKNOWN` 502.
- [ ] **Step 2:** FAIL. **Step 3:** code. **Step 4:** PASS.
- [ ] **Step 5:** Commit: `feat(web): route tra khách, tạo và đóng ticket TS24`

### Task 7: Hàng đợi lô trên trình duyệt

**Files:**
- Create: `apps/web/src/features/ts24/images/ticket-batch.ts`, `ticket-batch.test.ts`, `apps/web/src/features/ts24/images/prepare-image.ts` (+test phần thuần)

**Interfaces:**
- `prepareImage(file: File): Promise<{ name: string; mimeType: 'image/jpeg'; base64: string }>` — vẽ lại canvas cạnh dài ≤ `TS24_IMAGE_MAX_SIDE`, JPEG 0.85 (cách dùng canvas như `features/profile/resize-image.ts`); hàm thuần `fitSize(w: number, h: number, max: number): { w: number; h: number }` có test.
- `runTicketBatch(opts: { items: BatchItem[]; parallel: number; send: (item: BatchItem) => Promise<{ odooId: number; name: string; warning: string }>; onAuth: () => Promise<boolean>; onUpdate: (item: BatchItem) => void; signal: { stopped: boolean } }): Promise<void>`
  - `BatchItem.state: 'wait' | 'run' | 'ok' | 'unknown' | 'err'`.
  - Chạy tối đa `parallel`; lỗi mã `TS24` (502) hoặc lỗi mạng → `parallel = max(1, floor(parallel / 2))` và dòng `err`; `TS24_UNKNOWN` → `unknown`, không bao giờ chạy lại; `TS24_AUTH` → dòng về `wait`, ngừng lấy ảnh mới, chờ các request đang bay xong, gọi `onAuth()` **một lần**; `true` → chạy tiếp, `false` → kết thúc, ảnh còn lại giữ `wait`. `signal.stopped` → không lấy ảnh mới, request đang chạy chạy nốt.

- [ ] **Step 1: Test** với `send` giả: `never more than parallel in flight`; `halves parallel on 502, not below 1`; `unknown is never re-queued`; `auth pauses once and resumes` (4 request cùng nhận `TS24_AUTH` → `onAuth` gọi 1 lần, cả 4 gửi lại); `auth cancelled leaves the rest waiting`; `stop lets running requests finish and sends no new ones`; `fitSize(4000, 3000, 1600)` → `{ w: 1600, h: 1200 }`, ảnh nhỏ giữ nguyên.
- [ ] **Step 2:** FAIL. **Step 3:** code. **Step 4:** PASS.
- [ ] **Step 5:** Commit: `feat(web): hàng đợi tạo ticket chạy song song có hạ tải`

### Task 8: Màn `/ts24/images`

Trước khi code: cho người dùng xem lại mockup mục 2 và chốt cách hiện bảng 150 dòng ở 375px (đề xuất: mỗi ảnh một thẻ 2 hàng: tên/MST, trạng thái).

**Files:**
- Create: `apps/web/src/app/(pages)/(app)/ts24/images/page.tsx`, `apps/web/src/features/ts24/images/Ts24ImagesScreen.tsx` (+test), `ImageDropZone.tsx`, `BatchTable.tsx`, `useLeaveGuard.ts`, `apps/web/src/features/ts24/Ts24LoginDialog.tsx` (tách form đăng nhập khỏi `ConnectionCard.tsx`, `ConnectionCard` dùng lại)
- Modify: `apps/web/src/components/shell/nav.ts` (+`Sidebar.test.tsx`): mục `Tạo từ ảnh` `/ts24/images` trước `Cấu hình TS24`; `apps/web/src/features/kpi/useKpiDraft.ts` (+test): `addRows(rows: Editable[])`

**Interfaces:**
- Luồng theo spec 6.2: chọn/kéo thả ảnh + ô Ngày (mặc định hôm nay theo `Asia/Ho_Chi_Minh`, cảnh báo ngày tương lai như `Ts24.html:420`, `dateKey` dạng `yyyyMMdd`) → parse tên → `ts24.lookup` một lần cho cả lô → bảng xem trước ✓/✗ → nút `Tạo N ticket` → `ConfirmDialog` → `runTicketBatch`.
- Dữ liệu gửi mỗi ảnh: Template ticket hiệu lực từ `ts24.settings()` (`ticketType`, `tag`, `team` bắt buộc; thiếu → báo và link `/ts24/settings`, không cho Tạo); `title = ts24Title(kenhCode, abbrev, mst, dateKey)`; `logNote = fillTs24LogNote(template.logNote, { hoTen: user.fullName, nhom: template.nhom, noiDung, hinhThuc: kenh2, tiepNhan: ts24Stamp(dateKey, file.lastModified), hoanTat: ts24Stamp(dateKey, file.lastModified + 600000) })` (`Ts24.html:468-476`).
- Cuối lô: `closeTickets` theo nhóm `TS24_CLOSE_BATCH` cho các dòng `ok`; cập nhật tên còn thiếu từ `names`; `addRows(ts24DraftRows(name, ts24KenhRows(ticketType.name, tag.name, kenhCode), noiDung))` cho mọi dòng `ok`; hiện tóm tắt.
- Cảnh báo 6.3: `beforeunload` khi đang chạy; `useLeaveGuard(active)` bắt click `<a>` nội bộ (capture) khi đang chạy → `ConfirmDialog` câu ở Global Constraints → đồng ý thì `router.push(href)`; dải nhắc cố định; nút Dừng; `TS24_AUTH` → `Ts24LoginDialog`.

- [ ] **Step 1: Test** (Testing Library, api-client giả): `preview marks bad names and >5 MB files ✗ and counts valid`; `one lookup call for the batch`; `create asks ConfirmDialog with the exact text`; `locked while running` (vùng thả, nút Tạo, ô Ngày disabled); `end of batch closes ok rows in groups of 50, adds 2 draft rows per ticket and shows the summary`; `close failure keeps ✓ without đã đóng`; `missing template blocks create with a link to settings`; `leave guard asks before in-app navigation while running`; `addRows appends rows with new rowIds`.
- [ ] **Step 2:** FAIL. **Step 3:** code. **Step 4:** PASS.
- [ ] **Step 5:** Chụp `/ts24/images` web 1440px và 375px (bước xem trước; bước đang chạy dùng api-client giả), gửi người dùng duyệt.
- [ ] **Step 6:** Commit: `feat(web): màn tạo ticket TS24 từ ảnh`

### Task 9: Thử lô thật, tài liệu, kiểm toàn repo

Cần người dùng cho phép **từng lần** chạy: báo trước số ticket và MST/khách. Ticket thật gửi email cho khách.

**Files:**
- Modify: `docs/specs/ts24.md` (mục API 11b, bảng lỗi thêm `TS24_UNKNOWN`, kết quả lô thử), `docs/architecture.md` (module ts24: `ts24-ticket.service.ts`, bảng `ts24_ticket`, route mới, `features/ts24/images/`; bỏ "(chưa dựng)" của 11b)

- [ ] **Step 1:** Hỏi người dùng 1–2 ảnh thật (MST khách thử do người dùng chọn). Chạy trên local; kiểm trên Odoo: ảnh và log note gắn đúng ticket, tác giả log note là người dùng, ticket đóng ngay cuối lô không lỗi (nếu lỗi: thêm khoảng chờ trước đóng và ghi số đo, spec 5.3).
- [ ] **Step 2:** Nếu người dùng đồng ý, một lô nhỏ (≤ 10) để đo thời gian thực với `TS24_PARALLEL`; ghi số vào `docs/specs/ts24.md`.
- [ ] **Step 3:** Cập nhật tài liệu.
- [ ] **Step 4:** `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm --filter @ts24-htkh/db test:db`, `pnpm check:rls` đều sạch; `graphify update .`.
- [ ] **Step 5:** Commit: `docs: spec và kiến trúc mốc 11b tạo ticket từ ảnh`
- [ ] **Step 6:** Review cả nhánh so với `main` bằng subagent reviewer; lỗi Critical/Important: viết test fail trước rồi sửa. Migration `ts24_ticket` chạy trên staging **trước khi push** (Preview dùng chung DB staging), chỉ khi người dùng đồng ý.
