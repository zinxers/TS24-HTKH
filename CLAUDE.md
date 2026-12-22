# TS24-HTKH

Hệ thống báo cáo hỗ trợ khách hàng của Phòng HTKH, Công ty CP TS24: web (Next.js) và app desktop Windows (Tauri 2), monorepo pnpm + Turborepo, PostgreSQL. Người dùng giao tiếp bằng tiếng Việt.
**Dự án mới hoàn toàn, repo riêng `ts24-htkh`**, thay thế dần hệ thống cũ HTKH-KPI (Google Apps Script + Google Sheet).

Kiến trúc (nguồn chuẩn, đọc trước khi thiết kế hay thêm file): @docs/architecture.md
Quyết định kiến trúc: `docs/adr/` · Thuật ngữ: `docs/GLOSSARY.md` · Spec: `docs/specs/` · Vận hành: `docs/runbooks/`.
Quy tắc riêng theo vùng code nằm trong `.claude/rules/` (tự nạp khi làm việc với file tương ứng).

## Vai trò và cách làm việc (bắt buộc)

Claude là chuyên gia hỗ trợ làm việc cùng người dùng. Người dùng là người quyết định.

- Trước mỗi bước lớn (thiết kế, đổi kiến trúc, sửa nhiều file, migration, merge, deploy, phát hành desktop): nêu việc sẽ làm và đề xuất, chờ người dùng đồng ý.
- Có nhiều phương án: nêu ngắn ưu/nhược, đề xuất một phương án, để người dùng chọn.
- Giao diện: cho xem mẫu trước khi làm và cho xem lại sau khi làm (web desktop, web 375px, app Tauri). Chỉ xong khi người dùng duyệt.
- Dừng ở mỗi mốc kiểm tra được. Sau mỗi phần việc: tóm tắt đã làm gì, chưa kiểm tra gì, người dùng cần tự kiểm tra gì.
- Phân biệt rõ sự thật, giả định và ý kiến khi báo cáo.
- Không làm được bước nào trong plan thì báo ngay, không âm thầm dời về cuối.
- Mỗi mốc chạy một session mới để thực thi plan, review bằng subagent.
- Thay đổi kiến trúc (thêm package, đổi quy tắc phụ thuộc, đổi công nghệ): viết ADR mới trong `docs/adr/`, cập nhật `docs/architecture.md` và `.dependency-cruiser.cjs` trong cùng PR, rồi nhắc người dùng cập nhật Whiteboard.

## Quan hệ với hệ thống cũ HTKH-KPI (bắt buộc)

Hệ thống cũ **đã dừng 2026-12-17**; TS24-HTKH chạy production (ADR-0017). Repo cũ và Sheet giữ **chỉ đọc ít nhất 1 kỳ** (tới hết 2027-01-15) để tra cứu.

- **Không sửa, không commit, không `clasp push`, không deploy repo cũ** (`D:\Downloads\AI\HTKH-KPI`) từ dự án này.
- Repo cũ chỉ để **tham khảo**: quy tắc nghiệp vụ, test (`app/tests/*.test.js`), mẫu xlsx. Chuyển quy tắc sang thì chuyển kèm test và ghi nguồn trong `docs/specs/`.
- Google Sheet `HTKH-KPI-data` không bao giờ ghi. Dữ liệu đã chép xong (Mốc 15); `tools/sheets-migration` đã xóa (ADR-0016).
- Không dùng chung tài khoản dịch vụ, khóa hay secret giữa hai hệ thống.
- Tên miền, tên app, tên package dùng `ts24-htkh`, không dùng lại `htkh-kpi`.

## Production (bắt buộc)

- Chỉ có một môi trường deploy: production (Supabase ref `uakaccibucgboyhbzyzt`, Vercel `ts24-htkh`), vận hành theo `docs/runbooks/production.md`. **Preview của PR dùng chung DB production**: không thử thao tác ghi trên Preview; migration theo expand → contract.
- Sao lưu hằng ngày bằng `backup.yml`; khôi phục bằng workflow Restore (`restore.yml`) theo `docs/runbooks/khoi-phuc-backup.md`. Không commit hay để bản `.dump` chưa mã hóa ngoài thư mục tạm.

## Lệnh (chạy ở thư mục gốc)

| Việc | Lệnh |
|---|---|
| Cài đặt | `pnpm install` (CI: `pnpm install --frozen-lockfile`) |
| Chạy DB local | `pnpm supabase start` (dữ liệu giả từ `supabase/seed.sql`) |
| Chạy web | `pnpm turbo dev --filter=@ts24-htkh/web` → http://localhost:3000 |
| Chạy desktop | `pnpm --filter @ts24-htkh/desktop dev:desktop` (cần web local chạy trước; Rust + MSVC + WebView2) |
| Kiểm tra toàn repo | `pnpm turbo lint typecheck test` |
| Chỉ phần bị ảnh hưởng | `pnpm turbo lint typecheck test --filter=...[origin/main]` |
| Kiểm ranh giới lớp | `pnpm depcruise` |
| Test DB | `pnpm --filter @ts24-htkh/db test:db` (cần `pnpm supabase start`) |
| Test script phục hồi DB | `pnpm test:restore` (cần `pnpm supabase start`, `gpg`) |
| Kiểm RLS | `pnpm check:rls` |
| Tạo migration | `pnpm supabase migration new <ten_ngan>` |
| Chạy lại DB từ đầu | `pnpm supabase db reset` (chỉ local) |
| Sinh type từ DB | `pnpm --filter @ts24-htkh/db gen:types` |
| Build web | `pnpm turbo build --filter=@ts24-htkh/web` |
| Thêm dependency | `pnpm add <pkg> --filter <tên package>` |
| Đặt mật khẩu | `pnpm --filter @ts24-htkh/set-password start <email>` (xem `docs/runbooks/dat-mat-khau.md`) |

## Quy ước chung

- TypeScript `strict` toàn repo. Package nội bộ tên `@ts24-htkh/<tên>`, phụ thuộc nội bộ khai báo `"workspace:*"`.
- Đặt code đúng lớp theo `docs/architecture.md`; `pnpm depcruise` phải sạch. Không nới luật depcruise để code chạy được.
- OOP: Entity · Repository · Policy · Service · Route handler, mỗi class một vai trò (chi tiết trong `.claude/rules/`). Phụ thuộc truyền qua constructor, nối ở `packages/core/src/container.ts`. Logic thuần (tính kỳ, tuần lịch) là hàm thuần trong `@ts24-htkh/shared`.
- Lỗi dùng class chung: `AuthError` (401), `ForbiddenError` (403), `ValidationError` (400), `NotFoundError` (404), `ConflictError` (409). Thông báo tiếng Việt, không lộ stack hay SQL.
- Ngày giờ trả về client là chuỗi ISO 8601; hiển thị theo `Asia/Ho_Chi_Minh`.
- Một file vượt khoảng 200 dòng thì tách theo nghiệp vụ.

## Bảo mật (luôn áp dụng)

- **Secrets không bao giờ nằm trong code, test, log, commit hay file cài desktop.** Local: `.env.local` (gitignore). Vercel/GitHub: biến môi trường, Secrets. `.env.example` chỉ có tên biến.
- `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `SESSION_SECRET`, thông tin TS24 chỉ ở server, không bao giờ có tiền tố `NEXT_PUBLIC_`. Lộ key: đổi key ngay.
- **Frontend chỉ là gợi ý, backend mới là luật.** Mọi route (trừ đăng nhập) gọi `requireUser()`; mọi thao tác ghi gọi Policy trong Service.
- Đăng nhập bằng cookie `httpOnly`, `Secure`, `SameSite=Lax`, dùng chung cho web và cửa sổ Tauri.
- Thay đổi xác thực, phân quyền, RLS, CSP, capabilities Tauri, chia sẻ dữ liệu: hỏi người dùng trước.

## Quy tắc nghiệp vụ (giữ từ hệ thống cũ)

- **Kỳ TS24:** tuần = thứ Sáu tuần trước → hết thứ Năm; tháng N = ngày 16 tháng N-1 → hết ngày 15 tháng N; quý cố định (Quý 4 = 16/09 → 15/12, Quý 1 = 16/12 năm trước → 15/03). Chỉ tính bằng `@ts24-htkh/shared` (`period`, `quarter`).
- **Lịch làm việc:** tuần lịch = thứ Hai → thứ Bảy; tháng N gồm các tuần có thứ Sáu nằm trong tháng dương lịch N. Chỉ Trưởng phòng sửa và công bố.
- **Đúng một Trưởng phòng** (unique index `ux_one_head`); tài khoản Trưởng phòng không xóa được.
- **Email là ID cố định:** trigger chặn đổi email; cần email khác thì tạo tài khoản mới, khóa tài khoản cũ.
- Phó phòng phụ trách team được cấp vai trò `manager` của team đó.
- Thao tác tài khoản chỉ ghi `app_user` và `audit_log`, không thay đổi `kpi_report`. Báo cáo lưu họ tên và team tại lúc gửi.
- Báo cáo WR/MR/QR: `@ts24-htkh/xlsx-report` điền mẫu gốc bằng sửa XML ô, giữ nguyên định dạng; Quản lý ký `PP.`, Trưởng phòng ký `TP.`.
- Mọi thao tác thay đổi dữ liệu trên giao diện qua `ConfirmDialog`, trừ thao tác chỉ thêm dòng trống. Thao tác chỉ xem không hỏi.
- **TS24:** không lưu/log mật khẩu TS24; `session_id` chỉ ở server, mã hóa; hết phiên trả `TS24_AUTH`; không bao giờ tự gửi lại lệnh tạo ticket.

## Git và GitHub

- Trước khi sửa code: `git status` sạch. Mỗi thay đổi một nhánh `feat/...`, `fix/...`, `chore/...`.
- Conventional Commits, scope là package: `feat(core): soft delete tài khoản`.
- Không push thẳng `main`; mọi thay đổi qua PR, CI đạt, ít nhất 0 review.
- **Tag theo mốc, không theo PR:** sau khi mốc merge vào `main`, CI xanh và production chạy ổn, đề xuất gắn annotated tag (`git tag -a`) lên merge commit, message ghi tên mốc (vd `Mốc 7b: ảnh đại diện`). Chỉ gắn cho bản đã nghiệm thu; PR docs/chore lẻ không tag. SemVer: xong mốc `v0.N.0`, sửa lỗi sau mốc `v0.N.1`, chuyển hẳn từ hệ thống cũ `v1.0.0`. Chỉ push tag khi người dùng đồng ý. Tag mốc `v*` không kích hoạt workflow nào (không có `deploy.yml`: Vercel tự deploy `main`, ADR-0017). Tag phát hành desktop `desktop-vX.Y.Z` tách khỏi tag mốc `v*`; đẩy tag `desktop-v*` đăng GitHub Release công khai, cần người dùng đồng ý (`docs/runbooks/phat-hanh-desktop.md`).
- Commit `pnpm-lock.yaml` cùng thay đổi dependency. Không commit `.env*` (trừ `.env.example`), dữ liệu thật, file backup, `src-tauri/target/`.
- Kiểu xuống dòng LF.

## Tiêu chí hoàn thành

1. `pnpm turbo lint typecheck test` đạt, `pnpm depcruise` sạch, output sạch.
2. Có migration: `supabase db reset` chạy được; RLS bật cho bảng mới; đã sinh lại type.
3. Có thay đổi giao diện: chụp web (desktop, 375px) và app Tauri; người dùng đã duyệt.
4. Có thay đổi server/phân quyền: có test cho tài khoản bị chặn và tài khoản được phép.
5. Có thay đổi `apps/desktop` hoặc `packages/platform`: chạy thử `tauri dev` trên Windows.
6. Có ít nhất một lượt review (subagent reviewer hoặc `/code-review`) trước khi báo xong.
7. Báo rõ cái chưa kiểm tra được (vd chưa chạy trên production, chưa thử Windows 10).
8. Báo cáo, recap và câu hỏi gửi người dùng viết bằng tiếng Việt.

## Thực thi plan của một mốc

- **TDD:** mỗi task viết test fail trước, rồi code cho đạt. **Mỗi task một commit**, message đúng như plan ghi.
- **Review cả nhánh** (so với `main`) bằng một subagent reviewer trước khi báo xong.
- **Sửa lỗi Critical/Important** từ review: viết test fail tái hiện lỗi trước, rồi mới sửa.
- **Xong khi:** commit của từng task có mặt trong nhánh, toàn repo xanh (mục 1 phía trên), review đã xong và lỗi Critical/Important đã sửa.

## Lỗi đã gặp

Cập nhật khi một lỗi lặp lại 2 lần hoặc review bắt được lỗi lẽ ra phải biết. Mỗi dòng: lỗi → cách tránh.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
