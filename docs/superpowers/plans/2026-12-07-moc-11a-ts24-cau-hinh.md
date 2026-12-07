# Mốc 11a: Nền kết nối TS24 và màn Cấu hình Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dùng đăng nhập/đăng xuất TS24 (Odoo 15), xem trạng thái kết nối và độ trễ, cấu hình Template Ticket và Email tại trang `/ts24/settings`.

**Architecture:**
- `OdooClient` (`packages/core/src/integrations/ts24/`) chỉ biết JSON-RPC Odoo: gửi lệnh, gắn cookie `session_id`, timeout, ánh xạ lỗi sang `Ts24AuthError` / `Ts24LoginError` / `Ts24Error`.
- `Ts24SessionService`, `Ts24TemplateService` (`packages/core/src/modules/ts24/`) giữ nghiệp vụ: phiên lưu mã hóa AES-256-GCM trong bảng `ts24_session`, Template trong `ts24_template`, danh mục và giá trị tự điền đọc từ Odoo (gọi song song).
- Quy tắc thuần (viết tắt tên, tiêu đề, Subject theo team, gộp Template với giá trị tự điền, schema zod) ở `packages/shared/src/ts24/`.

**Tech Stack:** TypeScript strict, zod, postgres.js, Supabase migrations, Next.js route handlers, React, vitest, `node:crypto`, `fetch` của Node.

**Spec:** `docs/superpowers/specs/2026-12-07-moc-11-ket-noi-ts24-design.md` (đã duyệt, phần 11a). Mockup: `docs/superpowers/specs/2026-12-07-moc-11-ts24-mockup.html` (mục 1). Nguồn quy tắc cũ (chỉ đọc): `D:\Downloads\AI\HTKH-KPI\app\src\Ts24.js` L1–L241, `Pure.js` L1370–L1491, `Config.js` L65–L71, test `app/tests/ts24-pure.test.js`. Code cũ là chuẩn khi khác spec (spec mục 9.8).

## Global Constraints

- Nhánh `feat/moc-11a-ts24-cau-hinh`; nhánh đã có commit spec, mockup, plan. Conventional Commits, scope là package (`shared`, `core`, `db`, `web`, `docs`). Mỗi task một commit, message như ghi ở task. Không push `main`.
- Không sửa, không commit gì trong `D:\Downloads\AI\HTKH-KPI`. Không thêm dependency. `pnpm depcruise` sạch.
- Tài khoản Odoo **luôn là email web của người dùng** (`actor.email`); form chỉ hỏi mật khẩu (code cũ `ts24Login_`, khác mockup có ô tên đăng nhập). Odoo trả `username` khác email (so không phân biệt hoa thường) → lỗi `TS24_LOGIN` "Tài khoản TS24 phải trùng email đăng nhập web".
- Mật khẩu TS24 không lưu, không log, không trả về. `session_id` không bao giờ ra khỏi server, không vào log hay `audit_log`.
- Hằng số chép nguyên từ code cũ:
  - `TS24_TEMPLATE_NAMES = { team: 'Hỗ trợ kỹ thuật', category: 'Hỗ trợ', subCategory: 'Hỗ trợ kỹ thuật', tag: 'Hỗ trợ sử dụng', emailTicketType: 'Email HT (1500)' }`
  - `TS24_LOG_NOTE_DEFAULT` = 7 dòng nối `\n`: `Nội dung cần hỗ trợ: {noiDung}`, `Nhân viên gửi thông tin: {hoTen}`, `Thời gian tiếp nhận: {tiepNhan}`, `Nhóm: {nhom}`, `Hình thức hỗ trợ: {hinhThuc}`, `Nội dung đã hỗ trợ: {noiDung}`, `Thời gian hoàn tất: {hoanTat}`
  - Model Odoo theo ô chọn: `ticketType: 'helpdesk.ticket.type'`, `tag: 'helpdesk.tags'`, `team: 'helpdesk.team'`, `user`/`teamHead: 'res.users'`, `subject: 'helpdesk.sub.type'`, `category: 'helpdesk.category'`, `subCategory: 'helpdesk.subcategory'`.
  - Subject theo `team.short_name`: `TaxOnline` → `TaxOnline | Thuế điện tử`, `iBHXH` → `iBHXH | Bảo hiểm xã hội điện tử`, `iXHD` → `iXHD | Hóa đơn điện tử`, khác → `''`.
- Thông báo lỗi: `TS24_AUTH` (401) "Phiên TS24 đã hết hạn, vui lòng đăng nhập lại"; `TS24_LOGIN` (400) "Mật khẩu TS24 không đúng"; `TS24` (502) "Không kết nối được TS24, vui lòng thử lại" hoặc "TS24 báo lỗi: <message Odoo>".
- Biến môi trường server: `TS24_URL` (`https://web.ts24.com.vn`), `TS24_DB` (`web.ts24.com.vn`), `TS24_SESSION_KEY` (base64 của đúng 32 byte). Không tiền tố `NEXT_PUBLIC_`. Thiếu biến chỉ route TS24 lỗi.
- Mọi thao tác đổi dữ liệu trên giao diện (Đăng xuất, Lưu Template) qua `ConfirmDialog`; Đăng nhập không hỏi.
- File quá ~200 dòng thì tách theo nghiệp vụ.

## Review Focus

1. **Đăng nhập lại trong lúc lệnh khác đang chạy:** lệnh cũ gặp `TS24_AUTH` không được xóa phiên mới. Test ở Task 4 (`deleteIfMatches`) và Task 5 (`withSession`).
2. **Tài khoản bị khóa/xóa:** phiên TS24 phải mất theo. Test ở Task 5 (AccountService).
3. **Odoo trả HTML 404 thay vì JSON khi phiên mất:** phải ra `TS24_AUTH`, không phải `TS24`. Test ở Task 2.
4. **Cookie `x_session_id=` đứng trước `session_id=`:** phải lấy đúng `session_id`. Test ở Task 2.
5. **Odoo treo:** lệnh hết `timeoutMs` ra `TS24` "Không kết nối được…", route không treo tới `maxDuration`. Test ở Task 2.

---

### Task 1: Quy tắc thuần TS24 trong `shared`

**Files:**
- Create: `packages/shared/src/ts24/template.ts`, `packages/shared/src/ts24/template.test.ts`, `packages/shared/src/schemas/ts24.ts`, `packages/shared/src/schemas/ts24.test.ts`
- Modify: `packages/shared/src/index.ts` (export)

**Interfaces:**
- Produces:
  - `type Ts24Pick = { id: number; name: string }`
  - `type Ts24PickField = 'ticketType' | 'tag' | 'team' | 'teamHead' | 'user' | 'subject' | 'category' | 'subCategory'`
  - `type Ts24AutoField = 'abbrev' | 'teamHead' | 'user' | 'team' | 'subject' | 'category' | 'subCategory' | 'tag' | 'ticketType'`
  - `type Ts24TemplateKind = 'ticket' | 'email'`
  - `type Ts24EmailTemplate = Record<Ts24PickField, Ts24Pick | null> & { manual: Ts24AutoField[] }`
  - `type Ts24TicketTemplate = Ts24EmailTemplate & { kenhCode: 'C' | 'PI'; abbrev: string; nhom: string; logNote: string }`
  - `type Ts24Auto = Partial<Record<Ts24PickField, Ts24Pick | null>> & { abbrev: string; emailTicketType: Ts24Pick | null }`
  - `type Ts24Status = { reachable: boolean; latencyMs: number | null; loggedIn: boolean; odooLogin: string | null; odooName: string | null; checkedAt: string | null }`
  - `const TS24_TEMPLATE_NAMES`, `const TS24_LOG_NOTE_DEFAULT`, `const TS24_PICK_MODELS: Record<Ts24PickField, string>` (giá trị ở Global Constraints)
  - `ts24Abbrev(fullName: string): string`, `ts24Title(kenhCode: 'C' | 'PI', abbrev: string, mst: string, dateKey: string): string`, `ts24SubjectForTeam(shortName: string | null): string`
  - `ts24EffectiveTemplate(kind: 'ticket', saved: Ts24TicketTemplate | null, auto: Ts24Auto): Ts24TicketTemplate` và overload `kind: 'email'` → `Ts24EmailTemplate`. Trường tự điền (bỏ `abbrev` với email, bỏ `ticketType` với ticket) không nằm trong `saved.manual` lấy `auto` (email: `ticketType` lấy `auto.emailTicketType`); trường trong `manual` giữ giá trị đã lưu; `saved` null thì mọi trường tự điền lấy `auto`, trường khác rỗng/null, `kenhCode: 'C'`, `nhom: ''`, `logNote: TS24_LOG_NOTE_DEFAULT`, `manual: []`.
  - zod: `ts24LoginSchema` (`{ password: string 1..200 }`), `ts24TicketTemplateSchema`, `ts24EmailTemplateSchema`, `ts24SearchSchema` (`{ field: Ts24PickField; q: string 1..100 }`)

- [ ] **Step 1: Viết test fail.** `template.test.ts` chép từ `ts24-pure.test.js` cũ:
  - `ts24Abbrev('Phạm Nguyễn Phương Vy') === 'PNPVY'`, `'Phạm Đình Trữ' → 'PDTRU'`, `'  Đặng  Thị Ánh Tuyết ' → 'DTATUYET'`, `'Vy' → 'VY'`, `'Nguyễn Bảo Nguyên Minh' → 'NBNMINH'`
  - `ts24Title('C','PNPVY','0302030265','20261110') === '[HT-C]-PNPVY-0302030265-20261110'`; `'PI'` tương tự
  - `ts24SubjectForTeam('iBHXH') === 'iBHXH | Bảo hiểm xã hội điện tử'`; `ts24SubjectForTeam(null) === ''`
  - `ts24EffectiveTemplate('ticket', null, auto)`: `logNote === TS24_LOG_NOTE_DEFAULT`, `team === auto.team`, `ticketType === null`
  - `ts24EffectiveTemplate('ticket', saved có manual ['team'], auto)`: `team` = giá trị đã lưu, `tag` = `auto.tag`, `ticketType` = giá trị đã lưu
  - `ts24EffectiveTemplate('email', null, auto).ticketType === auto.emailTicketType`

  `schemas/ts24.test.ts` (luật lấy từ `ts24SaveDefaults_`):
  - ticket có `ticketType`/`tag`/`team` null → lỗi "Vui lòng chọn Ticket Type, Tags và Team"
  - `abbrev: 'Abc'` → lỗi (phải `/^[A-Z]{1,20}$/`); `kenhCode: 'X'` → lỗi
  - pick `{ id: 0, name: 'a' }` → lỗi (id nguyên > 0, name 1..200 ký tự, trim không rỗng)
  - email có `manual: ['abbrev']` → lỗi; ticket có `manual: ['ticketType']` → lỗi
  - `nhom` quá 50, `logNote` quá 4000 ký tự → lỗi

- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/shared test -- ts24` → FAIL (chưa có module)
- [ ] **Step 3: Viết code** trong `template.ts` và `schemas/ts24.ts`. `ts24Abbrev`: chuẩn hóa khoảng trắng, NFD bỏ dấu, `Đđ → D`, chữ đầu mỗi từ + nguyên từ cuối, in hoa.
- [ ] **Step 4: Chạy lại** → PASS; `pnpm turbo lint typecheck --filter=@ts24-htkh/shared` sạch
- [ ] **Step 5: Commit** `feat(shared): quy tắc và schema Template TS24`

---

### Task 2: `OdooClient` và lỗi TS24

**Files:**
- Create: `packages/core/src/integrations/ts24/odoo-client.ts`, `odoo-client.test.ts`
- Modify: `packages/core/src/errors.ts` (+ `errors.test.ts`), `packages/core/src/index.ts` (export lỗi)

**Interfaces:**
- Produces:
  - `class Ts24AuthError extends AppError` (`'TS24_AUTH'`, 401), `class Ts24LoginError` (`'TS24_LOGIN'`, 400, nhận message), `class Ts24Error` (`'TS24'`, 502, nhận message).
  - `interface OdooClientOptions { baseUrl: string; db: string; fetch?: typeof fetch; timeoutMs?: number /* mặc định 30000 */ }`
  - `class OdooClient`:
    - `authenticate(login: string, password: string): Promise<{ sessionId: string; uid: number; name: string; username: string }>`
    - `sessionInfo(sessionId: string): Promise<{ uid: number; name: string; username: string }>` (`/web/session/get_session_info`)
    - `destroy(sessionId: string): Promise<void>` (`/web/session/destroy`)
    - `versionInfo(): Promise<{ serverVersion: string }>` (`/web/webclient/version_info`)
    - `callKw<T>(sessionId: string, model: string, method: string, args: unknown[], kwargs?: Record<string, unknown>): Promise<T>` (`/web/dataset/call_kw/<model>/<method>`)
- Mọi lệnh: `POST` JSON `{ jsonrpc: '2.0', method: 'call', params, id: 1 }`, header `Cookie: session_id=<sid>` khi có sid, `signal: AbortSignal.timeout(timeoutMs)`.

- [ ] **Step 1: Viết test fail** với `fetch` giả:
  - `authenticate` lấy `sessionId` từ hai header set-cookie `x_session_id=bad; Path=/` và `session_id=abc123; Path=/; HttpOnly` → `'abc123'` (dùng `headers.getSetCookie()`)
  - `authenticate`: lỗi `data.name === 'odoo.exceptions.AccessDenied'` → `Ts24LoginError('Mật khẩu TS24 không đúng')`; thiếu cookie hoặc thiếu `uid` → `Ts24Error('TS24 báo lỗi: không nhận được phiên đăng nhập')`
  - `callKw`: lỗi `code: 100` → `Ts24AuthError`; `data.name === 'odoo.http.SessionExpiredException'` → `Ts24AuthError`; HTTP 404 body HTML khi có sid → `Ts24AuthError`
  - `callKw`: lỗi khác → `Ts24Error('TS24 báo lỗi: <data.message>')`; `fetch` ném lỗi mạng → `Ts24Error('Không kết nối được TS24, vui lòng thử lại')`
  - timeout: `fetch` giả chờ `signal` abort, `timeoutMs: 20` → `Ts24Error` kết nối, test xong < 1 giây
  - `callKw` gửi đúng URL `${baseUrl}/web/dataset/call_kw/res.users/search_read`, `params` `{ model, method, args, kwargs }`, header Cookie
  - `String(err)` và `err.message` không chứa sid `'abc123'` hay mật khẩu `'secret-pw'`
- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/core test -- odoo-client errors` → FAIL
- [ ] **Step 3: Viết code** `odoo-client.ts`, thêm 3 class lỗi vào `errors.ts`
- [ ] **Step 4: Chạy lại** → PASS
- [ ] **Step 5: Commit** `feat(core): OdooClient gọi JSON-RPC TS24 và ánh xạ lỗi`

---

### Task 3: Biến môi trường và mã hóa `session_id`

**Files:**
- Create: `packages/core/src/integrations/ts24/session-crypto.ts`, `session-crypto.test.ts`
- Modify: `packages/core/src/config/env.ts`, `env.test.ts`, `.env.example`

**Interfaces:**
- Produces:
  - `getTs24Env(source?: NodeJS.ProcessEnv): { url: string; db: string; sessionKey: Buffer }`. Thiếu biến: "Thiếu biến môi trường TS24_URL" (tương tự `TS24_DB`, `TS24_SESSION_KEY`); `TS24_URL` không phải URL: "TS24_URL không phải URL"; khóa giải base64 khác 32 byte: "TS24_SESSION_KEY phải là base64 của 32 byte".
  - `sealSessionId(key: Buffer, sessionId: string): string` → `base64(iv 12 byte | tag 16 byte | ciphertext)`; `openSessionId(key: Buffer, sealed: string): string` (AES-256-GCM, `node:crypto`).
- [ ] **Step 1: Viết test fail:** seal rồi open ra chuỗi gốc; seal hai lần cùng giá trị ra hai chuỗi khác; open bằng khóa khác ném lỗi; sửa 1 ký tự chuỗi sealed ném lỗi; các thông báo thiếu/sai biến ở trên; `getEnv` vẫn không cần biến TS24.
- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/core test -- session-crypto env` → FAIL
- [ ] **Step 3: Viết code**; `.env.example` thêm 3 tên biến (không giá trị)
- [ ] **Step 4: Chạy lại** → PASS
- [ ] **Step 5: Commit** `feat(core): biến môi trường TS24 và mã hóa session_id`

---

### Task 4: Bảng `ts24_session`, `ts24_template` và repository

**Files:**
- Create: `supabase/migrations/<timestamp>_ts24.sql` (tạo bằng `pnpm supabase migration new ts24`), `packages/db/src/repositories/ts24-session.repository.ts`, `ts24-template.repository.ts`, `ts24.repository.db.test.ts`
- Modify: `packages/db/src/index.ts`, `packages/db/src/types.generated.ts` (sinh lại)

**Interfaces:**
- Bảng (theo mẫu `holiday`: grant cho `ts24_app`, bật RLS, policy cho `ts24_app`, revoke `anon`, `authenticated`):
  - `ts24_session`: `user_id uuid primary key references app_user(id) on delete cascade`, `session_id_enc text not null`, `odoo_uid integer not null`, `odoo_login text not null`, `odoo_name text not null`, `created_at timestamptz not null default now()`, `checked_at timestamptz not null default now()`. Grant `select, insert, update, delete`.
  - `ts24_template`: `user_id uuid references app_user(id) on delete cascade`, `kind text not null check (kind in ('ticket','email'))`, `data jsonb not null`, `updated_at timestamptz not null default now()`, `primary key (user_id, kind)`; trigger `set_updated_at`. Grant `select, insert, update`.
- Produces:
  - `Ts24SessionRow = { userId: string; sessionIdEnc: string; odooUid: number; odooLogin: string; odooName: string; checkedAt: string }`
  - `Ts24SessionRepository`: `get(userId): Promise<Ts24SessionRow | null>`, `upsert(row: Omit<Ts24SessionRow, 'checkedAt'>): Promise<void>` (ghi đè, `checked_at = now()`), `touch(userId): Promise<void>`, `deleteByUser(userId): Promise<void>`, `deleteIfMatches(userId, sessionIdEnc): Promise<void>` (chỉ xóa khi còn đúng phiên đó)
  - `Ts24TemplateRepository`: `list(userId): Promise<{ kind: 'ticket' | 'email'; data: unknown }[]>`, `upsert(userId, kind, data: unknown): Promise<void>`
- [ ] **Step 1: Viết test DB fail:** upsert lần 2 ghi đè lần 1; `deleteIfMatches` với sid cũ không xóa phiên mới, với sid đúng thì xóa; `touch` đổi `checkedAt`; template upsert hai kind rồi list ra 2 dòng; xóa cứng `app_user` trong test thì hai bảng mất dòng.
- [ ] **Step 2: Chạy** `pnpm supabase db reset` rồi `pnpm --filter @ts24-htkh/db test:db -- ts24` → FAIL
- [ ] **Step 3: Viết migration và repository**; `pnpm --filter @ts24-htkh/db gen:types`
- [ ] **Step 4: Chạy lại** → PASS; `pnpm check:rls` sạch
- [ ] **Step 5: Commit** `feat(db): bảng ts24_session, ts24_template và repository`

---

### Task 5: Phiên TS24, quyền, xóa phiên khi khóa/xóa tài khoản

**Files:**
- Create: `packages/core/src/modules/ts24/ts24-session.service.ts`, `ts24-session.service.test.ts`, `ts24.policy.ts`
- Modify: `packages/core/src/policies/permissions.ts` (+ test), `packages/core/src/unit-of-work.ts` (Repos thêm `ts24Sessions`), `packages/core/src/modules/accounts/account.service.ts` (+ test), `packages/core/src/container.ts`, `packages/core/src/index.ts`

**Interfaces:**
- Consumes: `OdooClient` (Task 2), `sealSessionId`/`openSessionId`, `getTs24Env` (Task 3), `Ts24SessionRepository` (Task 4), `Ts24Status` (Task 1).
- Produces:
  - `type Ts24Action = 'ts24.use'`; `canTs24(actor, action): boolean` → `true` (`requireUser` đã chặn tài khoản khóa). `Ts24Policy.assert(actor, action)`; mọi method public của service TS24 gọi nó đầu tiên.
  - `class Ts24SessionService({ odoo: () => OdooClient; sessions; uow; sessionKey: () => Buffer; now?: () => number })` (`odoo`, `sessionKey` là hàm để thiếu env chỉ làm hỏng route TS24):
    - `status(actor): Promise<Ts24Status>`: có phiên → `sessionInfo` đo ms, `touch`, `loggedIn: true`; gặp `Ts24AuthError` → `deleteIfMatches`, trả `loggedIn: false` kèm kết quả `versionInfo`. Không phiên → `versionInfo` đo ms. `versionInfo` ném `Ts24Error` → `reachable: false, latencyMs: null` (không ném).
    - `login(actor, password): Promise<Ts24Status>`: `authenticate(actor.email, password)`; `username` khác `actor.email` (không phân biệt hoa thường) → `Ts24LoginError('Tài khoản TS24 phải trùng email đăng nhập web')`; trong `uow.transaction`: `users.findByIdForUpdate(actor.id)` còn `active` (không thì `AuthError` với thông báo phiên hết hạn đang dùng) rồi `ts24Sessions.upsert`.
    - `logout(actor): Promise<void>`: `destroy` (nuốt `Ts24Error`), `deleteByUser`.
    - `withSession<T>(actor, fn: (sid: string) => Promise<T>): Promise<T>`: không phiên → `Ts24AuthError`; `fn` ném `Ts24AuthError` → `deleteIfMatches(actor.id, sessionIdEnc đã đọc)` rồi ném lại. Task 7 và 11b/11c dùng hàm này.
  - `AccountService`: `setStatus(..., 'locked')` và `delete` gọi thêm `ts24Sessions.deleteByUser(id)` trong cùng transaction.
- [ ] **Step 1: Viết test fail** (OdooClient và repo giả):
  - `login` thành công lưu `sessionIdEnc` ≠ sid gốc, `openSessionId` ra sid gốc; trả `loggedIn: true, odooLogin: email`
  - `login` với username Odoo khác email → `TS24_LOGIN`, không lưu
  - `login` khi tài khoản vừa bị khóa (`findByIdForUpdate` trả `locked`) → `AuthError`, không lưu
  - `status` phiên hết hạn → xóa phiên, `loggedIn: false`; Odoo không tới được → `reachable: false`
  - `withSession`: repo đã có phiên mới (sessionIdEnc khác) khi `fn` ném `Ts24AuthError` → phiên mới còn nguyên
  - `logout` khi `destroy` lỗi mạng vẫn xóa phiên
  - `AccountService`: khóa và xóa tài khoản gọi `ts24Sessions.deleteByUser(id)`; mở khóa thì không
- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/core test -- ts24 account` → FAIL
- [ ] **Step 3: Viết code**, nối vào `container.ts` (`ts24SessionService`; `OdooClient` tạo từ `getTs24Env()` lần đầu dùng)
- [ ] **Step 4: Chạy lại** → PASS; `pnpm turbo typecheck --filter=@ts24-htkh/core` sạch
- [ ] **Step 5: Commit** `feat(core): phiên TS24 mã hóa, đăng nhập, đăng xuất, kiểm tra kết nối`

---

### Task 6: Route phiên TS24 và điểm dừng kiểm kết nối từ Vercel

**Files:**
- Create: `apps/web/src/app/api/v1/ts24/session/route.ts`, `route.test.ts` (theo mẫu test route hiện có)
- Modify: `apps/web/src/lib/api-client.ts`

**Interfaces:**
- Consumes: `getContainer().ts24SessionService` (Task 5), `ts24LoginSchema` (Task 1).
- Produces: `GET /api/v1/ts24/session` → `{ status: Ts24Status }`; `POST` body `{ password }` → `{ status }`; `DELETE` → `{ ok: true }`. Mỗi handler `handle()` + `requireUser()`; `export const maxDuration = 60`. `apiClient.ts24.status()`, `.login(password)`, `.logout()`.
- [ ] **Step 1: Viết test fail:** chưa đăng nhập web → 401; `POST` thiếu password → 400 tiếng Việt; service ném `Ts24LoginError` → 400 `code: 'TS24_LOGIN'`; mật khẩu trong body không xuất hiện trong `console.error` khi lỗi 500.
- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/web test -- ts24` → FAIL
- [ ] **Step 3: Viết route và api-client**
- [ ] **Step 4: Chạy lại** → PASS
- [ ] **Step 5: Commit** `feat(web): API phiên TS24`
- [ ] **Step 6: ĐIỂM DỪNG (spec 9.6).** Báo người dùng thêm 3 biến `TS24_*` vào Vercel (Preview) theo hướng dẫn ở Task 10, push nhánh, mở Preview, gọi `GET /api/v1/ts24/session` khi đã đăng nhập web. Kỳ vọng `reachable: true`, có `latencyMs`. `reachable: false` → **dừng mốc**, báo người dùng (TS24 có thể chặn IP Vercel). Không đăng nhập TS24 hộ người dùng.

---

### Task 7: Template, danh mục, tìm, giá trị tự điền

**Files:**
- Create: `packages/core/src/modules/ts24/ts24-template.service.ts`, `ts24-template.service.test.ts`
- Modify: `packages/core/src/container.ts`, `packages/core/src/unit-of-work.ts` (store type nếu cần), `packages/core/src/index.ts`

**Interfaces:**
- Consumes: `Ts24SessionService.withSession` (Task 5), `OdooClient.callKw`, `Ts24TemplateRepository` (Task 4), `TS24_PICK_MODELS`, `TS24_TEMPLATE_NAMES`, `ts24Abbrev`, `ts24SubjectForTeam`, schema Template (Task 1), `UserRepository.listActive`, `TeamRepository.list` (có `short_name`).
- Produces `class Ts24TemplateService({ session: Ts24SessionService; odoo: () => OdooClient; templates; users; teams })`:
  - `settings(actor): Promise<{ auto: Ts24Auto; templates: { ticket: Ts24TicketTemplate | null; email: Ts24EmailTemplate | null }; ticketTypes: Ts24Pick[]; tags: Ts24Pick[] }>`
    - `auto.abbrev = ts24Abbrev(actor.fullName)`; `auto.user = { id: odooUid, name: odooName }` của phiên
    - `auto.teamHead`: actor `head` → `auto.user`; khác → Trưởng phòng đang hoạt động, tìm `res.users` theo đúng họ tên
    - `auto.team / subject / category / subCategory / tag / emailTicketType`: tìm theo tên (`search_read [[['name','=',name]]]`, `fields: ['name']`, `limit: 2`), không đúng 1 kết quả → `null`; tên Subject từ `ts24SubjectForTeam(short_name team của actor)`, tên rỗng → `null`, không gọi Odoo
    - `ticketTypes`, `tags`: `search_read [[]]`, `fields: ['name']`
    - **Mọi lệnh Odoo của `settings` chạy song song trong một `Promise.all`** (spec 5.3)
  - `search(actor, field: Ts24PickField, q: string): Promise<Ts24Pick[]>`: `search_read [[['name','ilike',q]]]`, `limit: 10`, model từ `TS24_PICK_MODELS` (client không chọn model)
  - `save(actor, kind, data): Promise<Ts24TicketTemplate | Ts24EmailTemplate>`: kiểm bằng schema Task 1 (lỗi → `ValidationError`), `templates.upsert`
- [ ] **Step 1: Viết test fail** (odoo giả ghi lời gọi):
  - `settings` gọi song song: odoo giả đếm số lời gọi đang chạy cùng lúc, kỳ vọng > 1
  - Trưởng phòng: `auto.teamHead` = `auto.user`, không tìm `res.users`; Nhân viên: tìm theo họ tên Trưởng phòng
  - Tên trả 2 kết quả → trường đó `null`
  - team không có `short_name` khớp → `auto.subject === null`, không gọi `helpdesk.sub.type`
  - `search` với `field: 'team'` gọi model `helpdesk.team`, `limit: 10`
  - `save` thiếu Team → `ValidationError` "Vui lòng chọn Ticket Type, Tags và Team", không ghi DB
  - không có phiên → `Ts24AuthError`
- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/core test -- ts24-template` → FAIL
- [ ] **Step 3: Viết code**
- [ ] **Step 4: Chạy lại** → PASS
- [ ] **Step 5: Commit** `feat(core): Template TS24, danh mục và giá trị tự điền`

---

### Task 8: Route Template, tìm và api-client

**Files:**
- Create: `apps/web/src/app/api/v1/ts24/settings/route.ts` (`GET`), `apps/web/src/app/api/v1/ts24/templates/[kind]/route.ts` (`PUT`), `apps/web/src/app/api/v1/ts24/search/route.ts` (`GET ?field=&q=`), test route
- Modify: `apps/web/src/lib/api-client.ts`

**Interfaces:**
- Produces: `apiClient.ts24.settings()`, `.saveTemplate(kind, data)`, `.search(field, q)`. `kind` khác `ticket|email` → 400. Mọi route `requireUser`, `maxDuration = 60`.
- [ ] **Step 1: Test fail:** `PUT templates/abc` → 400; `GET search?field=partner` → 400; service ném `Ts24AuthError` → 401 `code: 'TS24_AUTH'`.
- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/web test -- ts24` → FAIL
- [ ] **Step 3: Viết route**
- [ ] **Step 4: Chạy** → PASS
- [ ] **Step 5: Commit** `feat(web): API Template và tìm danh mục TS24`

---

### Task 9: Màn Cấu hình TS24 (`/ts24/settings`)

**Files:**
- Create: `apps/web/src/app/(pages)/(app)/ts24/settings/page.tsx`, `apps/web/src/features/ts24/Ts24SettingsScreen.tsx`, `ConnectionCard.tsx`, `TemplateCard.tsx`, `PickBox.tsx`, test `*.test.tsx`
- Modify: `apps/web/src/components/shell/nav.ts` (+ `nav.test.ts`, `Sidebar.test.tsx`), `apps/web/src/components/shell/icons.tsx` (icon `ts24`)

**Interfaces:**
- Consumes: `apiClient.ts24.*` (Task 6, 8), `ts24EffectiveTemplate`, `ts24Title`, `TS24_LOG_NOTE_DEFAULT` (Task 1), `ConfirmDialog`, `PageHead`.
- Bố cục theo mockup mục 1: thẻ **Kết nối** trên, thẻ **Template của tôi** dưới.
  - Nav: thêm `{ href: '/ts24/settings', label: 'Cấu hình TS24', icon: 'ts24' }` sau `/schedule`, mọi vai trò.
  - Kết nối: `loggedIn` → "Đã đăng nhập – tài khoản <odooLogin> (<odooName>) · kiểm tra lúc HH:mm · độ trễ N ms" (giờ `Asia/Ho_Chi_Minh`), nút "Kiểm tra lại", "Đăng xuất TS24" (`ConfirmDialog`). Chưa đăng nhập: dòng "Tài khoản TS24: <email web>", ô mật khẩu, nút "Đăng nhập". `reachable: false` → "Không kết nối được TS24".
  - Template: chỉ hiện khi đã đăng nhập; tab Ticket | Email thông báo; giá trị hiển thị = `ts24EffectiveTemplate(kind, saved, auto)`. Mỗi ô chọn là `PickBox` (gõ ≥ 1 ký tự gọi `search`; Ticket Type và Tags chọn từ danh sách của `settings`). Trường tự điền có nhãn "(tự điền)"; đổi tay thì thêm vào `manual`; nút nhỏ "Dùng giá trị tự điền" bỏ khỏi `manual`. Tab Ticket thêm Kênh mặc định C/PI, Tên viết tắt, Nhóm, mẫu log note, nút "Dùng mẫu log note chuẩn" (chỉ điền ô, chưa lưu), dòng "Xem trước tiêu đề" = `ts24Title(kenhCode, abbrev, '<MST>', yyyyMMdd hôm nay)`. Nút Lưu qua `ConfirmDialog`.
  - API trả `TS24_AUTH` bất kỳ lúc nào → tải lại trạng thái, thẻ Kết nối về form đăng nhập.
- [ ] **Step 1: Test fail:** chưa đăng nhập hiện ô mật khẩu và email web, không hiện Template; Đăng nhập gọi `login` rồi hiện "Đã đăng nhập"; Đăng xuất mở ConfirmDialog, xác nhận mới gọi `logout`; đổi Team tay rồi Lưu gửi `manual` chứa `team`; "Dùng mẫu log note chuẩn" điền đúng `TS24_LOG_NOTE_DEFAULT`; Lưu thiếu Team hiện lỗi từ API; nav có `/ts24/settings` cho `staff`.
- [ ] **Step 2: Chạy** `pnpm --filter @ts24-htkh/web test -- ts24 nav Sidebar` → FAIL
- [ ] **Step 3: Viết giao diện** theo token và class sẵn có (không thêm thư viện)
- [ ] **Step 4: Chạy** → PASS
- [ ] **Step 5: Commit** `feat(web): màn Cấu hình TS24`

---

### Task 10: Tài liệu, ADR, runbook

**Files:**
- Create: `docs/adr/0012-phien-ts24-ma-hoa-trong-db.md` (theo `0000-mau-adr.md`), `docs/specs/ts24.md` (quy tắc đã chuyển: email là tài khoản TS24, Template, tự điền, lỗi; nguồn `Ts24.js`/`Pure.js` kèm dòng)
- Modify: `docs/architecture.md` (bỏ "(chưa dựng)" ở tích hợp TS24 và `ts24` trong cây; thêm đoạn module ts24 như các module khác; migrations thêm `ts24_session`, `ts24_template`), `docs/runbooks/staging.md` (biến môi trường: 3 biến TS24, lệnh tạo khóa `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`; đổi khóa = `delete from ts24_session;` rồi mọi người đăng nhập TS24 lại), `.dependency-cruiser.cjs` chỉ khi luật hiện có chặn `integrations/` (không nới luật khác).
- ADR-0012: lưu `session_id` mã hóa AES-256-GCM trong DB, khóa riêng `TS24_SESSION_KEY`; đã loại API key Odoo, dán session_id, tài khoản chung, trình duyệt gọi thẳng Odoo (CORS) (spec v1); đổi khóa làm mất mọi phiên.
- [ ] **Step 1: Viết tài liệu**
- [ ] **Step 2: Chạy** `pnpm turbo lint typecheck test` và `pnpm depcruise` → sạch
- [ ] **Step 3: Commit** `docs: ADR-0012 phiên TS24, spec ts24, runbook biến môi trường`
- [ ] **Step 4:** Nhắc người dùng cập nhật Whiteboard kiến trúc.

---

## Hoàn thành mốc 11a

- Toàn repo xanh: `pnpm turbo lint typecheck test`, `pnpm depcruise`, `pnpm --filter @ts24-htkh/db test:db`, `pnpm check:rls`, `pnpm supabase db reset`.
- Review cả nhánh bằng subagent reviewer; sửa Critical/Important theo TDD.
- Chụp `/ts24/settings` desktop 1440px và 375px (chưa đăng nhập TS24; trạng thái đã đăng nhập cần người dùng tự đăng nhập TS24 trên Preview/staging). Tauri: ghi chưa kiểm.
- PR vào `main`; không merge khi chưa được người dùng đồng ý. Migration staging chạy theo `docs/runbooks/staging.md` sau khi merge.
- Báo người dùng: đã làm gì, chưa kiểm gì, người dùng cần tự kiểm (đăng nhập TS24 thật, Template tự điền đúng tên trên TS24).
