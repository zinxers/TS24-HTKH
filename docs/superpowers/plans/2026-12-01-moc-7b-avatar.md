# Mốc 7b: ảnh đại diện Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dùng tự đặt, thay, gỡ ảnh đại diện; đồng nghiệp thấy ảnh ở `/accounts` và `/team`.

**Architecture:** File JPEG nằm ở bucket private `avatars` của Supabase Storage; `app_user.avatar_key` trỏ tới file hiện tại. Server đọc, ghi qua `FileStorage` (`packages/storage`), giao diện chỉ gọi `/api/v1`. Trình duyệt thu ảnh bằng canvas trước khi gửi.

**Tech Stack:** Next 16, React 19, TypeScript strict, Vitest, PostgreSQL (Supabase), `fetch` gọi Storage REST. Không thêm dependency.

**Spec:** `docs/superpowers/specs/2026-12-01-moc-7b-avatar-design.md` (đã duyệt, gồm cả 6 điểm ở mục 9).

**Duyệt:** người dùng duyệt plan ngày 2026-12-01. Thực thi bằng `superpowers:executing-plans` (Native), TDD, mỗi task một commit đúng message trong plan.

## Global Constraints

- Nhánh `feat/moc-7b-avatar`. Conventional Commits, scope là package. LF. Không push `main`. Không dòng attribution trong commit, PR.
- Không đụng `D:\Downloads\AI\HTKH-KPI`. `D:\Downloads\AI\TEMPLATES\` chỉ đọc. Không tự xóa file của người dùng.
- Không chạy migration, tạo bucket hay ghi gì trên staging. Không đọc, in, commit giá trị secret. Không đổi RLS, grant, CSP, cookie, `proxy.ts`.
- Ảnh: `image/jpeg`, 256×256, 1 byte đến 100 KB (`AVATAR_MAX_BYTES = 100 * 1024`), bắt đầu `FF D8 FF`. File chọn tối đa 10 MB.
- Bucket `avatars`, đường dẫn `<userId>/<avatarKey>.jpg`, `avatarKey` là uuid mới mỗi lần tải lên.
- Không URL công khai hay signed URL. Thiếu `SUPABASE_URL` hoặc `SUPABASE_SERVICE_ROLE_KEY` chỉ làm hỏng route avatar.
- Thông báo lỗi tiếng Việt, không lộ khóa, URL nội bộ, stack.
- `.claude/rules/*.md` áp dụng theo vùng code. File khoảng 200 dòng trở xuống. Trước khi tìm code: `graphify query`; sau khi sửa code: `graphify update .`.

## Review Focus

1. Hai lần tải lên song song của một người: cuối cùng `avatar_key` trỏ tới file còn tồn tại, không xóa nhầm file đang dùng (Task 4).
2. Body chia khúc không có `Content-Length`, lớn hơn 100 KB: dừng đọc, 400, không gọi Storage (Task 5).
3. Storage chậm hoặc chết: PUT/GET trả lỗi sau timeout, trang vẫn dùng được, avatar lùi về chữ cái đầu (Task 3, 6).
4. Ảnh lỗi rồi người dùng tải ảnh mới: `Avatar` phải thử lại với `avatarKey` mới, không kẹt ở chữ cái đầu (Task 6).
5. File chọn hỏng, không phải ảnh, hoặc PNG trong suốt: báo lỗi rõ; nền trong suốt thành trắng, không thành đen (Task 7).

---

### Task 1: Mockup, chờ duyệt

**Files:** Create `docs/superpowers/specs/2026-12-01-moc-7b-avatar-mockup.html`

- [ ] **Step 1:** Mockup tự chứa, dùng token `globals.css`, ở 1440px và 375px, sáng và tối: menu người dùng có mục "Ảnh đại diện" (trên "Sửa họ tên"); hộp thoại chưa có ảnh, đang có ảnh, đã chọn ảnh mới, báo lỗi; hàng `/accounts` và bảng `/team` với avatar 28px (có ảnh và chữ cái đầu); khung chi tiết thành viên 40px. Ảnh mẫu là hình vẽ, không dùng ảnh người thật.
- [ ] **Step 2:** DỪNG. Chờ người dùng duyệt. Không viết code giao diện (Task 6–8) trước khi duyệt. Task 2–5 không phụ thuộc mockup nhưng chỉ làm khi người dùng đồng ý.
- [ ] **Step 3:** Commit `docs: mockup ảnh đại diện Mốc 7b đã duyệt`.

### Task 2: Cột `avatar_key` và `avatarKey` trong DTO

**Files:**
- Create: migration bằng `pnpm supabase migration new avatar_key`
- Modify: `packages/db/src/types.generated.ts` (sinh lại), `packages/db/src/repositories/user.repository.ts`, `session.repository.ts`, `audit-log.repository.ts`
- Modify: `packages/shared/src/auth.ts`, `schemas/accounts.ts`, `kpi-team.ts`; `packages/core/src/modules/auth/auth.dto.ts`, `accounts/account.dto.ts`, `kpi/team-kpi.service.ts`
- Modify: fixture trong các test có `CurrentUser`, `UserRow`, `AccountView`, `TeamKpiRow`, `TeamMemberKpi` (typecheck chỉ ra hết)

**Interfaces — Produces:** `avatarKey: string | null` trên `CurrentUser`, `AccountView`, `TeamKpiRow`, `TeamMemberKpi`; `UpdateUserPatch.avatarKey?: string | null`; `AuditAction` thêm `'avatar.set' | 'avatar.remove'`.

- [ ] **Step 1:** Test DB trong file test của `UserRepository`: `update(id, { avatarKey: K })` trả `avatar_key = K`; `findById`, `findByIdForUpdate`, `listActive` trả cùng giá trị; `update(id, { avatarKey: null })` trả `null`. Test `SessionRepository.findActiveWithUser`: `user.avatar_key` đúng.
- [ ] **Step 2:** Test core: `TeamKpiService.report` và `member` cho `avatarKey` của người đang ở team; người đã rời team ra `null`. Chạy, phải FAIL.
- [ ] **Step 3:** Migration đúng một câu `alter table public.app_user add column avatar_key uuid;` (`audit_log.action` là `text` không có check, không cần sửa).
- [ ] **Step 4:** `pnpm supabase db reset`, `gen:types`, sửa repository và DTO. Cột liệt kê tường minh ở **ba** nơi: `columns()`, `listActive`, `findActiveWithUser`.
- [ ] **Step 5:** `pnpm turbo lint typecheck test`, `test:db`, `pnpm check:rls` đạt. Commit `feat(db): cột avatar_key và avatarKey trong DTO`.

### Task 3: `packages/storage`

**Files:** Create `packages/storage/src/file-storage.ts`, `supabase-file-storage.ts`, `supabase-file-storage.test.ts`; Modify `src/index.ts`, `src/index.test.ts`, `supabase/config.toml`

**Interfaces — Produces:**

```ts
export interface FileStorage {
  put(path: string, bytes: Uint8Array, contentType: string): Promise<void>; // không ghi đè
  get(path: string): Promise<Uint8Array | null>; // null khi không có
  remove(path: string): Promise<void>; // không có file vẫn thành công
}
export class StorageError extends Error {}
export interface SupabaseStorageConfig { url: string; serviceRoleKey: string; bucket: string }
export class SupabaseFileStorage implements FileStorage {
  constructor(config: () => SupabaseStorageConfig, fetchFn?: typeof fetch, timeoutMs?: number); // mặc định 10000
}
```

`config` là hàm, gọi ở lần dùng đầu tiên. `index.ts` bỏ `PACKAGE_NAME` của khung rỗng, `index.test.ts` đổi sang kiểm export mới.

- [ ] **Step 1:** Test với `fetch` giả: `put` gửi POST đúng đường dẫn, header `apikey` và `authorization`, `x-upsert: false`; `get` trả bytes; `get` với phản hồi không tìm thấy trả `null` (Storage có thể trả HTTP 400 kèm `statusCode: "404"` trong JSON: nhận cả hai dạng); `remove`; HTTP 500, lỗi mạng và timeout (cả khi đang đọc body) ném `StorageError` mà `message` không chứa `url` hay `serviceRoleKey`; constructor không gọi `config`.
- [ ] **Step 2:** Chạy FAIL, cài đặt, chạy PASS.
- [ ] **Step 3:** `config.toml`: `[storage.buckets.avatars]` với `public = false`, `file_size_limit = "100KiB"`, `allowed_mime_types = ["image/jpeg"]`.
- [ ] **Step 4:** Thử thật với Supabase local (`pnpm supabase start` đầy đủ): put, get, put lại cùng đường dẫn bị từ chối, remove, get ra `null`; gọi public URL và gọi bằng anon key đều bị chặn. Script thử để trong thư mục tạm, không commit. Ghi vào báo cáo khóa local thuộc dạng JWT hay `sb_secret_` (không ghi giá trị); dạng nào không chạy thì sửa và thêm test.
- [ ] **Step 5:** Commit `feat(storage): FileStorage và SupabaseFileStorage`.

### Task 4: `AvatarService` và quyền

**Files:** Create `packages/core/src/modules/avatars/avatar.policy.ts`, `avatar.service.ts`, `avatar.service.test.ts`; Modify `packages/core/src/policies/permissions.ts` và test, `config/env.ts` và test, `container.ts`, `index.ts`; `packages/shared` thêm `AVATAR_MAX_BYTES`

**Interfaces — Consumes:** Task 2, Task 3. **Produces:**

```ts
export type AvatarAction = 'avatar.set' | 'avatar.view';
export function canAvatar(actor: CurrentUser, action: AvatarAction, targetId: string): boolean; // set: actor.id === targetId; view: true
export function getStorageEnv(source?: NodeJS.ProcessEnv): { url: string; serviceRoleKey: string };
export class AvatarService {
  constructor(deps: { users: UserStore; uow: UnitOfWork; storage: FileStorage; newKey?: () => string });
  set(actor: CurrentUser, bytes: Uint8Array): Promise<CurrentUser>;
  remove(actor: CurrentUser): Promise<CurrentUser>;
  read(actor: CurrentUser, userId: string): Promise<Uint8Array>; // NotFoundError khi không có
}
// Container.avatarService: AvatarService
```

- [ ] **Step 1:** Test quyền: `avatar.set` mình được, người khác bị chặn (kể cả `head`); `avatar.view` cả ba vai trò được.
- [ ] **Step 2:** Test service:
  - 0 byte, 102401 byte, sai chữ ký: `ValidationError`, không gọi Storage. 102400 byte hợp lệ: nhận.
  - Thành công: put `<id>/<key>.jpg` trước transaction; `avatar_key` đổi; audit `avatar.set` không chứa bytes; file cũ bị xóa.
  - `put` lỗi: DB và audit không đổi. Transaction lỗi: file mới bị xóa, ném đúng lỗi gốc, kể cả khi xóa cũng lỗi.
  - Xóa file cũ lỗi: vẫn thành công, có `console.warn` không chứa bí mật.
  - Khóa cũ lấy từ hàng đã khóa trong transaction (Review Focus 1): `actor.avatarKey` cũ khác với DB thì xóa file theo DB.
  - `remove` khi đã `null`: không audit, không gọi Storage. `remove` bình thường: `null`, audit `avatar.remove`, xóa file.
  - `read`: người đã xóa, không có ảnh, Storage trả `null` đều `NotFoundError`; tài khoản bị khóa vẫn đọc được.
- [ ] **Step 3:** Test env: `getEnv()` không cần hai biến Supabase; `getStorageEnv({})` ném lỗi nêu tên biến thiếu.
- [ ] **Step 4:** Chạy FAIL, cài đặt, nối container (`new SupabaseFileStorage(() => ({ ...getStorageEnv(), bucket: 'avatars' }))`), chạy PASS, `pnpm depcruise`.
- [ ] **Step 5:** Commit `feat(core): AvatarService và quyền ảnh đại diện`.

### Task 5: API

**Files:** Create `apps/web/src/app/api/v1/me/avatar/route.ts` (`PUT`, `DELETE`), `apps/web/src/app/api/v1/users/[id]/avatar/route.ts` (`GET`), `apps/web/src/app/api/v1/_lib/read-bytes.ts`, `apps/web/src/app/api/v1/avatar.route.test.ts`

**Interfaces — Produces:** `readBytes(req: Request, max: number): Promise<Uint8Array>` (vượt `max` thì hủy stream, ném `ValidationError`).

- [ ] **Step 1:** Test: cả ba route không phiên ra 401 và không gọi service; `PUT` sai `Content-Type` ra 400; body stream quá cỡ không có `Content-Length` ra 400, service không được gọi (Review Focus 2); `PUT`, `DELETE` hợp lệ trả `{ user }`; `GET` id không phải uuid ra 400; `GET` hợp lệ có `Content-Type: image/jpeg`, `Cache-Control: private, max-age=3600`, `X-Content-Type-Options: nosniff`; lỗi Storage ra 500 chung; phản hồi lỗi không có `max-age`.
- [ ] **Step 2:** Chạy FAIL, cài đặt theo mẫu `reports/[type]/file/route.ts`, chạy PASS.
- [ ] **Step 3:** `pnpm turbo build --filter=@ts24-htkh/web`. Commit `feat(web): API ảnh đại diện`.

### Task 6: Component `Avatar` và các nơi hiện

**Files:** Create `apps/web/src/components/Avatar.tsx`, `Avatar.test.tsx`; Modify `lib/api-client.ts`, `features/profile/UserMenu.tsx` (bỏ `initials` cục bộ), `features/accounts/AccountsScreen.tsx`, `features/team/TeamTable.tsx`, `features/team/MemberPanel.tsx`, CSS liên quan, fixture

**Interfaces — Produces:** `Avatar({ userId, fullName, avatarKey, size }: { userId: string; fullName: string; avatarKey: string | null; size: 28 | 36 | 40 | 96 })`, `initials(fullName: string): string`; `avatarUrl(userId: string, avatarKey: string): string` trong `lib/api-client.ts`, trả `/api/v1/users/<userId>/avatar?v=<avatarKey>`.

- [ ] **Step 1:** Test: `avatarKey` null hiện chữ cái đầu, không có `img`; có khóa thì `img` `alt=""` và đúng `src`; sự kiện `error` lùi về chữ cái đầu; đổi `avatarKey` sau lỗi thì hiện lại `img` (Review Focus 4). Tên truy cập các nút hiện có không đổi.
- [ ] **Step 2:** Chạy FAIL, cài đặt, gắn vào bốn nơi. Tài khoản của chính mình trong `/accounts` lấy `avatarKey` từ `me` như `fullName`. Cột dính trái của bảng giữ nền đục.
- [ ] **Step 3:** Chạy PASS. Commit `feat(web): component Avatar ở thanh bên, tài khoản, team`.

### Task 7: Thu ảnh và hộp thoại

**Files:** Create `apps/web/src/features/profile/resize-image.ts`, `resize-image.test.ts`, `AvatarDialog.tsx`, `AvatarDialog.test.tsx`; Modify `UserMenu.tsx`, `UserMenu.test.tsx`, `lib/api-client.ts` và test, `components/FormDialog.tsx` (thêm `submitDisabled?: boolean`)

**Interfaces — Produces:** `cropSquare(w: number, h: number): { sx: number; sy: number; size: number }`; `resizeAvatar(file: File): Promise<Blob>`; `apiClient.me.setAvatar(blob: Blob): Promise<CurrentUser>`; `apiClient.me.removeAvatar(): Promise<CurrentUser>`.

- [ ] **Step 1:** Test: `cropSquare(400, 200)` là `{ sx: 100, sy: 0, size: 200 }`, `cropSquare(200, 400)` là `{ sx: 0, sy: 100, size: 200 }`; file trên 10 MB báo "Ảnh tối đa 10 MB"; giải mã lỗi báo "Không đọc được ảnh, hãy chọn ảnh khác"; nền được tô trắng trước khi vẽ (Review Focus 5); kết quả trên 100 KB thì giảm chất lượng, vẫn vượt thì báo "Không đọc được ảnh, hãy chọn ảnh khác".
- [ ] **Step 2:** Test hộp thoại: chưa chọn thì "Lưu" tắt; không có ảnh thì không có "Gỡ ảnh"; chọn xong chỉ xem trước, chưa gọi API; "Lưu" và "Gỡ ảnh" qua `ConfirmDialog`; thành công gọi `setMe`, đóng hộp; lỗi API hiện trong hộp, giữ ảnh đã chọn; đóng hộp thì gọi `URL.revokeObjectURL`.
- [ ] **Step 3:** Chạy FAIL, cài đặt (`createImageBitmap` với `imageOrientation: 'from-image'` để ảnh điện thoại không bị xoay), chạy PASS.
- [ ] **Step 4:** Commit `feat(web): đặt và gỡ ảnh đại diện`.

### Task 8: Kiểm tra cuối, tài liệu, chờ duyệt ảnh chụp

**Files:** Modify `docs/architecture.md`, `docs/runbooks/staging.md`

- [ ] **Step 1:** `architecture.md`: bỏ nhãn "(chưa dựng)" của storage, `packages/platform` giữ nhãn; thêm module `avatars`, route, `Avatar`.
- [ ] **Step 2:** `staging.md`: hai biến mới (Sensitive, Production và Preview); tạo bucket `avatars` private, 100 KB, `image/jpeg`, không policy; sửa mục 3: migration thêm cột mà code mới đọc thì chạy **trước** khi merge.
- [ ] **Step 3:** Chạy toàn bộ: `pnpm turbo lint typecheck test`, `pnpm depcruise`, build web, `db reset`, `gen:types` (không diff), `test:db`, `pnpm check:rls`.
- [ ] **Step 4:** Chạy app thật với Supabase local đầy đủ: đặt ảnh dọc, ngang, PNG trong suốt; thay; gỡ; đăng nhập Quản lý xem ảnh Nhân Viên; Esc trong hộp thoại ở 375px không đóng thanh bên; tắt Storage thì lùi về chữ cái đầu và đăng nhập vẫn chạy. Chụp 1440px và 375px, sáng và tối.
- [ ] **Step 5:** Commit tài liệu `docs: cập nhật kiến trúc và runbook cho ảnh đại diện`. Review cả nhánh (so với `main`) bằng một subagent reviewer, gồm cả bảo mật. Phát hiện Critical/Important: viết test fail trước rồi sửa, commit riêng. Chạy lại Step 3.
- [ ] **Step 6:** DỪNG. Gửi ảnh chụp cho người dùng duyệt, nêu chưa kiểm: staging, Tauri. Chỉ push và mở PR khi người dùng duyệt. Lưu ý **trước khi push**: người dùng chạy migration staging (Preview của PR dùng chung DB), tạo bucket, đặt hai biến Vercel. Nhắc cập nhật whiteboard.
