# Ghi nhớ đăng nhập trên máy này: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ô tick "Ghi nhớ đăng nhập trên máy này" ở màn đăng nhập: có tick thì phiên sống 7 ngày không dùng / tối đa 30 ngày và cookie còn sau khi tắt trình duyệt/app; không tick giữ như cũ.

**Architecture:** Cờ `remember` đi từ `LoginForm` → `POST /auth/login` (zod) → `AuthService.login` → cột mới `user_session.remember`. `AuthService` tính hạn theo cờ, có hạn tối đa `created_at + 30 ngày`. Route đặt `Max-Age` cookie khi có cờ. Không sửa `apps/desktop`.

**Tech Stack:** TypeScript strict, zod, Next.js route handlers, postgres-js, Supabase migrations, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-16-ghi-nho-dang-nhap-design.md` · ADR: `docs/adr/0014-ghi-nho-dang-nhap.md` · Mẫu: `docs/superpowers/specs/2026-12-16-ghi-nho-dang-nhap-mockup.html`

## Global Constraints

- Nhánh `feat/ghi-nho-dang-nhap` (worktree `D:\Downloads\AI\TS24-HTKH-ghi-nho`). Không đụng nhánh `feat/moc-14b-desktop-release`.
- Hằng: `SESSION_IDLE_SECONDS = 21600` (giữ), `REMEMBER_IDLE_SECONDS = 604800`, `REMEMBER_MAX_SECONDS = 2592000`, `SESSION_REFRESH_AFTER_SECONDS = 300` (giữ).
- Không tick: hành vi y như ADR-0008 (cookie không `Max-Age`, 6 giờ, không hạn tối đa).
- Không lưu mật khẩu, email ở client. localStorage chỉ khóa `ts24-htkh:login-remember`, giá trị `'1'`/`'0'`.
- Copy giao diện đúng từng chữ: nhãn `Ghi nhớ đăng nhập trên máy này`; dòng nhỏ `Giữ đăng nhập tới 30 ngày. Không chọn khi dùng máy chung.`
- TDD: test fail trước. Mỗi task một commit, message đúng như ghi. Conventional Commits, scope là package. LF.
- Không đổi CSP, capabilities Tauri, quyền DB, `.dependency-cruiser.cjs`.
- Xong khi: `pnpm turbo lint typecheck test` đạt, `pnpm depcruise` sạch, `pnpm --filter @ts24-htkh/db test:db` đạt, `pnpm check:rls` đạt, `supabase db reset` chạy được.

## Review Focus

1. Phiên ghi nhớ đã chạm hạn tối đa: request tiếp không được gọi `extend` (không ghi DB mỗi request) và không được kéo quá `created_at + 30 ngày` → test ở Task 3.
2. Body đăng nhập không có `remember` (client cũ, đang deploy): phải chạy như không tick → test ở Task 1 và Task 4.
3. `remember` gửi sai kiểu (`"true"`, `1`): trả 400, không coi là tick → test ở Task 1.
4. localStorage ném lỗi (chế độ riêng tư, chặn storage): form vẫn hiện và đăng nhập được → test ở Task 5.
5. Đăng xuất khi cookie có `Max-Age`: cookie phải bị xóa (`maxAge: 0`) → test ở Task 4.

---

### Task 1: Schema đăng nhập nhận `remember`

**Files:**
- Modify: `packages/shared/src/schemas/auth.ts`
- Test: `packages/shared/src/schemas/auth.test.ts`

**Interfaces:**
- Produces: `loginSchema` có `remember: z.boolean().default(false)`; `LoginInput = z.input<typeof loginSchema>` (client được bỏ `remember`); output của `schemas.login.parse` luôn có `remember: boolean`.

- [ ] **Step 1: Viết test fail** trong `describe('schemas.login')`:

```ts
it('remember mặc định false, nhận boolean', () => {
  expect(schemas.login.parse({ email: 'a@b.vn', password: 'x' })).toEqual({ email: 'a@b.vn', password: 'x', remember: false });
  expect(schemas.login.parse({ email: 'a@b.vn', password: 'x', remember: true }).remember).toBe(true);
});
it.each(['true', 1, null])('remember sai kiểu %j bị từ chối', (remember) => {
  expect(schemas.login.safeParse({ email: 'a@b.vn', password: 'x', remember }).success).toBe(false);
});
```
Sửa test cũ dòng 6 thành `toEqual({ email: 'a@b.vn', password: 'x', remember: false })`.

- [ ] **Step 2:** `pnpm --filter @ts24-htkh/shared test -- auth` → FAIL (thiếu `remember`).
- [ ] **Step 3:** Thêm `remember: z.boolean().default(false)` vào `loginSchema`; đổi `LoginInput` sang `z.input<typeof loginSchema>`.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/shared test -- auth` → PASS; `pnpm turbo typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(shared): schema đăng nhập nhận remember`

### Task 2: Cột `user_session.remember` và repository

**Files:**
- Create: `supabase/migrations/<timestamp>_user_session_remember.sql` (tạo bằng `pnpm supabase migration new user_session_remember`)
- Modify: `packages/db/src/repositories/session.repository.ts`, `packages/db/src/types.generated.ts` (sinh lại)
- Test: `packages/db/src/repositories/auth.db.test.ts`

**Interfaces:**
- Produces:
  - `SessionRepository.create(userId: string, tokenHash: string, expiresAt: Date, remember: boolean): Promise<void>`
  - `SessionWithUser = { sessionId: string; expiresAt: string; createdAt: string; remember: boolean; user: UserRow }`

- [ ] **Step 1: Viết test fail** (cùng kiểu transaction rollback của các test phiên đang có):
  - `create(id, 'nho-1', future(), true)` rồi `findActiveWithUser('nho-1')` → `remember === true`, `createdAt` là chuỗi parse được, cách `Date.now()` dưới 5 giây.
  - `create(id, 'khong-nho', future(), false)` → `remember === false`.
  - Insert thẳng bằng SQL không có cột `remember` (`insert into user_session (user_id, token_hash, expires_at) …`) → đọc ra `remember === false` (bản web cũ vẫn insert được).
  - Sửa các lời gọi `create(…)` cũ trong file thêm tham số `false`.
- [ ] **Step 2:** `pnpm supabase start` (nếu chưa), `pnpm --filter @ts24-htkh/db test:db -- auth` → FAIL.
- [ ] **Step 3:** Migration, đúng một câu:
```sql
-- Ghi nhớ đăng nhập (ADR-0014). Dòng cũ = false: hành vi như ADR-0008.
alter table public.user_session add column remember boolean not null default false;
```
Rồi `pnpm supabase db reset`, `pnpm --filter @ts24-htkh/db gen:types`. Sửa `create` (insert thêm `remember`) và `findActiveWithUser` (select `s.remember, s.created_at as session_created_at`, trả `createdAt`, `remember`).
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/db test:db` → PASS; `pnpm check:rls` → PASS.
- [ ] **Step 5:** Commit `feat(db): cột remember cho user_session`

### Task 3: AuthService tính hạn phiên ghi nhớ

**Files:**
- Modify: `packages/core/src/modules/auth/auth.service.ts`, `packages/core/src/index.ts` (nếu cần xuất hằng)
- Test: `packages/core/src/modules/auth/auth.service.test.ts`

**Interfaces:**
- Consumes: `SessionRepository.create(…, remember)`, `SessionWithUser.createdAt/remember` (Task 2).
- Produces: `AuthService.login(email: string, password: string, remember?: boolean): Promise<LoginResult>` (mặc định `false`); hằng xuất từ `@ts24-htkh/core`: `REMEMBER_IDLE_SECONDS = 604800`, `REMEMBER_MAX_SECONDS = 2592000`.

Luật (spec 4.1):
- hạn mới: không nhớ `now + 6h`; nhớ `min(now + 7d, Date.parse(createdAt) + 30d)` (lúc login `createdAt = now`).
- `authenticate`: `idle = remember ? 7d : 6h`; `lastRefresh = expiresAt − idle`; gọi `extend` chỉ khi `now − lastRefresh > 5 phút` **và** hạn mới `> expiresAt`.

- [ ] **Step 1: Sửa fake + viết test fail.** `FakeSession` thêm `remember: boolean`, `createdAt: Date`; fake `create` nhận tham số thứ tư và lưu `createdAt = this.now`; fake `findActiveWithUser` trả `createdAt: s.createdAt.toISOString(), remember: s.remember`. Test mới (`DAY = 86400_000`):
  - `login(…, true)`: `fake.sessions[0].remember === true`, `expiresAt === NOW + 7*DAY`.
  - `login(…)` không cờ: `remember === false`, `expiresAt === NOW + IDLE_MS` (test cũ giữ).
  - phiên nhớ, `fake.now = NOW + 6 phút`, `authenticate` → `extend` tới `NOW + 6 phút + 7*DAY`.
  - phiên nhớ, `fake.now = NOW + 25*DAY` (sau các lần gia hạn để phiên còn sống: đặt `expiresAt` của phiên về `NOW + 26*DAY` trước khi gọi) → `extend` tới đúng `NOW + 30*DAY`.
  - phiên nhớ có `expiresAt = NOW + 30*DAY`, `fake.now = NOW + 29*DAY` → không có lời gọi `extend:`.
  - phiên không nhớ: test "gia hạn dưới 5 phút…" cũ giữ nguyên, vẫn PASS.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/core test -- auth.service` → FAIL.
- [ ] **Step 3:** Cài luật trên trong `login`/`authenticate`; thay `expiryFrom(now)` bằng một hàm riêng nhận `(now, remember, createdAt)`. Xuất hai hằng mới cạnh `SESSION_IDLE_SECONDS` ở chỗ core đang xuất hằng auth.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/core test` → PASS; `pnpm turbo typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(core): phiên ghi nhớ 7 ngày, tối đa 30 ngày`

### Task 4: Route đăng nhập và cookie `Max-Age`

**Files:**
- Modify: `apps/web/src/app/api/v1/_lib/session-cookie.ts`, `apps/web/src/app/api/v1/auth/login/route.ts`
- Test: `apps/web/src/app/api/v1/auth/auth.routes.test.ts`

**Interfaces:**
- Consumes: `AuthService.login(email, password, remember)`, `REMEMBER_MAX_SECONDS` (Task 3); `schemas.login` (Task 1).
- Produces: `setSessionCookie(token: string, remember: boolean): Promise<void>` — có cờ thì thêm `maxAge: REMEMBER_MAX_SECONDS`, không cờ thì không có `maxAge` (sửa comment "Không Max-Age" cho đúng).

- [ ] **Step 1: Viết test fail** trong `describe('POST /auth/login')`:
  - body `{ email, password, remember: true }` → `service.login` gọi với `('a@b.vn', 'x', true)`; `jar.get(COOKIE).options.maxAge === 2592000`, `httpOnly/secure/sameSite 'lax'/path '/'` giữ.
  - body không có `remember` → `service.login` gọi với `('a@b.vn', 'x', false)`; `options.maxAge` là `undefined`. Sửa assert cũ `toHaveBeenCalledWith('a@b.vn', 'x')` thành có `false`.
  - body `remember: 'true'` → 400, `service.login` không được gọi.
  - logout sau khi đăng nhập có nhớ → cookie `value ''`, `options.maxAge === 0`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test -- auth.routes` → FAIL.
- [ ] **Step 3:** Route lấy `remember` từ `schemas.login.parse`, truyền vào `login` và `setSessionCookie`.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/web test -- auth.routes` → PASS.
- [ ] **Step 5:** Commit `feat(web): route đăng nhập đặt cookie 30 ngày khi ghi nhớ`

### Task 5: Ô tick trên LoginForm

**Files:**
- Modify: `apps/web/src/features/auth/LoginForm.tsx`, `apps/web/src/app/login.css`
- Test: `apps/web/src/features/auth/LoginForm.test.tsx`

**Interfaces:**
- Consumes: `apiClient.auth.login(input: LoginInput)` (`LoginInput` từ Task 1, có `remember?`).

Giao diện theo mẫu đã duyệt: `<label className="login-remember">` chứa `<input type="checkbox">` và `<span>` nhãn + `<small>` dòng nhắc; đặt sau field mật khẩu, trước khối lỗi. CSS chép từ khối "Phần mới" trong file mẫu (`.login-remember`, `input`, `input:focus-visible`, `span`, `small`); thêm `.login-remember:has(input:disabled) { opacity: 0.6; cursor: default; }`; thêm `.login-remember input` vào khối `prefers-reduced-motion` chỉ nếu có transition (mẫu không có).

- [ ] **Step 1: Viết test fail** (`beforeEach` thêm `localStorage.clear()`):
  - `getByRole('checkbox', { name: /Ghi nhớ đăng nhập trên máy này/ })` có, mặc định không tick; có chữ `Giữ đăng nhập tới 30 ngày. Không chọn khi dùng máy chung.`
  - tick rồi gửi → `apiClient.auth.login` gọi với `{ email: 'a@b.vn', password: 'matkhau', remember: true }`; `localStorage.getItem('ts24-htkh:login-remember') === '1'`.
  - không tick gửi → gọi với `remember: false`.
  - `localStorage.setItem('ts24-htkh:login-remember', '1')` trước render → sau mount checkbox đã tick (`await waitFor`).
  - bỏ tick → khóa thành `'0'`.
  - `vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error() })` (và `setItem` tương tự) → form vẫn render, tick + gửi vẫn gọi `login` với `remember: true`.
  - đang gửi (promise chưa xong) → checkbox `disabled`.
  - Sửa các test cũ đang assert tham số `login` (nếu có) thêm `remember: false`.
- [ ] **Step 2:** `pnpm --filter @ts24-htkh/web test -- LoginForm` → FAIL.
- [ ] **Step 3:** State `remember` khởi tạo `false`; `useEffect` lúc mount đọc localStorage trong `try/catch`; `onChange` ghi `'1'`/`'0'` trong `try/catch`; `onSubmit` gửi `{ email, password, remember }`. CSS như trên.
- [ ] **Step 4:** `pnpm --filter @ts24-htkh/web test` → PASS; `pnpm turbo lint typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(web): ô tick ghi nhớ đăng nhập trên màn đăng nhập`

### Task 6: Kiểm tra cuối, ảnh chụp, tài liệu

**Files:**
- Create: `docs/superpowers/specs/ghi-nho-shots/` (ảnh `web-1440.png`, `web-375.png`, `tauri.png`)
- Modify: `docs/superpowers/specs/2026-12-16-ghi-nho-dang-nhap-design.md` (mục "Chưa kiểm" nếu có), `CLAUDE.md` mục "Lỗi đã gặp" chỉ khi có lỗi lặp

- [ ] **Step 1:** `pnpm turbo lint typecheck test` → PASS; `pnpm depcruise` → no violations; `pnpm --filter @ts24-htkh/db test:db` → PASS; `pnpm check:rls` → PASS; `pnpm supabase db reset` chạy xong.
- [ ] **Step 2:** Chạy web local, chụp trang `/login` ở 1440 và 375; đăng nhập có tick bằng tài khoản seed, đóng tab mở lại → vẫn vào; đăng xuất → về `/login`, mở lại phải đăng nhập.
- [ ] **Step 3:** `pnpm --filter @ts24-htkh/desktop dev:desktop`: đăng nhập có tick, tắt app, mở lại → vào thẳng; chụp `tauri.png`. Không tick: tắt mở lại → phải đăng nhập.
- [ ] **Step 4:** `graphify update .` nếu có `graphify-out/`.
- [ ] **Step 5:** Commit `docs(auth): ảnh chụp ghi nhớ đăng nhập`
- [ ] **Step 6:** Review cả nhánh so với `main` bằng subagent reviewer; lỗi Critical/Important: viết test fail tái hiện rồi sửa, mỗi sửa một commit `fix(<scope>): …`.
- [ ] **Step 7:** Báo người dùng (tiếng Việt): đã làm gì, chưa kiểm gì (staging, Windows 10, WebView2 bản cài NSIS), người dùng tự kiểm gì. Hỏi trước khi push/mở PR. Nhắc: **phải chạy migration trên Supabase staging trước khi bản web mới lên** (code mới insert và select cột `remember`; thiếu cột thì đăng nhập lỗi). Bản web cũ chạy được với cột mới vì cột có default.
