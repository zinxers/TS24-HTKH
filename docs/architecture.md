# Kiến trúc TS24-HTKH

Tài liệu này là **nguồn chuẩn** của kiến trúc. Whiteboard "TS24-HTKH: kiến trúc monorepo" chỉ là bản hình minh họa:
khi hai nơi khác nhau, tài liệu này đúng. Mọi thay đổi kiến trúc đi kèm một ADR trong `docs/adr/`.

Phần ghi **(chưa dựng)** là thiết kế đích, code chưa có. Dựng xong thì bỏ nhãn trong cùng PR.

## 1. Sơ đồ 5 lớp

```mermaid
flowchart TB
  subgraph FE["Frontend"]
    WEB["Web: Next.js trên trình duyệt<br/>apps/web/src/app/(pages)"]
    DESK["Desktop Windows: Tauri 2 vỏ mỏng<br/>apps/desktop (mở URL web)"]
  end
  API["API: /api/v1 (Route Handlers)<br/>apps/web/src/app/api/v1"]
  BE["Backend: Service · Policy<br/>packages/core"]
  DB[("Database: PostgreSQL (Supabase)<br/>packages/db + supabase/migrations")]
  FS[("File storage: Supabase Storage<br/>packages/storage")]

  WEB -- "HTTPS + cookie httpOnly" --> API
  DESK -- "HTTPS + cookie httpOnly (cùng tên miền)" --> API
  API --> BE
  BE --> DB
  BE --> FS
```

| Lớp | Vị trí | Trách nhiệm | Không được |
|---|---|---|---|
| Frontend | `apps/web/src/app/(pages)`, `components/`, `features/`, `lib/`; `apps/desktop` | Hiển thị, form, gợi ý quyền (ẩn/hiện nút) | Chứa luật nghiệp vụ, gọi Supabase trực tiếp |
| API | `apps/web/src/app/api/v1/**/route.ts` | Đọc request, `requireUser()`, kiểm input (zod), gọi service, trả JSON + mã lỗi | Viết SQL, chứa nghiệp vụ |
| Backend | `packages/core` | Nghiệp vụ, phân quyền (Policy), nhật ký, tích hợp TS24 (`integrations/ts24`) | Biết về HTTP, import `react`/`next` |
| Database | `packages/db`, `supabase/migrations` | Kết nối, transaction, repository, soft delete; schema, constraint, trigger, RLS | Chứa luật nghiệp vụ trong repository |
| File storage | `packages/storage` | Interface `FileStorage` + `SupabaseFileStorage` (gọi HTTP, bucket private `avatars`) | Bucket public |

Package dùng chung:
- `packages/shared`: logic thuần (kỳ, quý, năm, tuần lịch), hằng số, schema zod. Không IO, không phụ thuộc package nào.
- `packages/xlsx-report`: điền mẫu WR/MR/QR/YR, đối soát, lịch làm việc bằng sửa XML ô.
- `packages/platform`: interface `Platform` (hiện chỉ `saveFile`: lưu file) + `webPlatform`, `tauriPlatform`, chọn lúc chạy bằng `getPlatform()`.
- `packages/config`: tsconfig, eslint, prettier.

## 2. Quy tắc phụ thuộc

Được kiểm tra trong CI bằng `pnpm depcruise` (`.dependency-cruiser.cjs`). Mũi tên = "được import".

```
apps/web (pages, components, features, lib) ──► shared, platform
apps/web (api)                              ──► core, shared
apps/desktop                                ──► (không package nghiệp vụ nào)
tools/*                                     ──► core, db, shared
core                                        ──► db, storage, xlsx-report, shared
db, storage, xlsx-report                    ──► shared
platform                                    ──► (không package nghiệp vụ nào)
shared                                      ──► (không gì cả)
```

- Package chỉ import những gì khai báo trong `dependencies` của nó (pnpm chặn import "ké").
- `core`, `db`, `storage` đánh dấu `server-only`, không khai báo `react`, `next`.
- Không phụ thuộc vòng.
- Mọi file trong `apps/web/src` không thuộc `app/api/` là lớp giao diện. Luật kiểm cả `import type` (ADR-0006).

## 3. Cây thư mục

```
ts24-htkh/
├─ apps/
│  ├─ web/                        @ts24-htkh/web — Next.js, deploy Vercel (Root Directory = apps/web)
│  │  ├─ src/app/(pages)/          login; các trang còn lại nằm trong (app)/
│  │  │  └─ (app)/                 nhóm route có khung app (AppShell): trang chủ, kpi (kpi, kpi/mine, kpi/rates), schedule, team, reports, evaluation, accounts, ts24 (ts24/images, ts24/ticket, ts24/email, ts24/close, ts24/settings)
│  │  ├─ src/app/api/v1/           route handler mỏng → @ts24-htkh/core
│  │  │  └─ _lib/                  handle() (lỗi → JSON), parseVi() (thông báo zod tiếng Việt), readJson(), readXlsx(), requireUser(), cookie phiên
│  │  ├─ src/proxy.ts              gợi ý điều hướng theo cookie có/không (lớp giao diện, không phải luật)
│  │  ├─ src/components/           Avatar (ảnh đại diện, lùi về chữ cái đầu), ConfirmDialog, useConfirmAction (hỏi xác nhận rồi chạy thao tác ghi), FormDialog, LoadError (câu lỗi tải + Thử lại), useFocusNext (đưa focus tới phần tử vừa thêm), PageHead (tiêu đề trang), Sparkline (SVG tay, không thư viện biểu đồ), Logo, DialogClose (nút × của hộp thoại), ThemeMenu, shell/ (AppShell, Rail, TopBar, CommandPalette, SubDock, PageSkeleton, nav.ts, greeting.ts)
│  │  ├─ public/teams/              icon và ảnh team (webp), gán theo shortName ở features/team/team-art.ts
│  │  ├─ public/bg/                 ảnh nền khung kính mờ wallpaper.webp và bản mờ sẵn cho panel wallpaper-blur.webp (nguồn ở CREDITS.md)
│  │  ├─ src/features/<nghiệp vụ>/ màn hình + hook: accounts, auth, evaluation, home, kpi, profile, reports, schedule, team, ts24
│  │  ├─ src/lib/api-client.ts     nơi duy nhất giao diện gọi API (nhóm ts24 ở api-client-ts24.ts, nhóm file KPI ở api-client-kpi.ts, phần fetch chung ở api-request.ts)
│  │  ├─ src/lib/current-user.tsx  context người dùng hiện tại cho khung app
│  │  └─ tests/e2e/               (chưa dựng)
│  └─ desktop/                    @ts24-htkh/desktop — Tauri 2 vỏ mỏng (Mốc 14a)
│     ├─ src/offline.html, offline.js, updating.html, start.css (kiểu chung theo trang đăng nhập), bg/wallpaper.webp (bản chép ảnh nền web)
│     └─ src-tauri/  (src/{main,lib,nav,reach,update}.rs, build.rs, capabilities/{remote,remote-dev,local}.json, tauri.conf.json, tauri.dev.conf.json, permissions/, icons/)
├─ packages/
│  ├─ core/                       src/policies/ (ma trận quyền), src/modules/ (auth, accounts, avatars, kpi: gồm team-kpi.service.ts, reports: ReportService, ReconcileService, ReportPolicy; schedule: ScheduleService, SchedulePolicy; evaluation: EvaluationService, EvaluationPolicy; holidays: HolidayService, HolidayPolicy; ts24: Ts24SessionService, Ts24TemplateService, Ts24TicketService, Ts24Policy), container.ts; integrations/ts24/ (OdooClient, session-crypto)
│  ├─ db/  storage/  xlsx-report/  shared/  config/
│  └─ platform/                   Platform, webPlatform, tauriPlatform, getPlatform
├─ tools/
│  └─ set-password/               CLI đặt mật khẩu khẩn cấp; đường chính là trang /accounts (runbooks/dat-mat-khau.md)
├─ supabase/                      migrations/ (team, app_user, user_session, audit_log, kpi_report, kpi_rate, report_note, work_schedule, staff_evaluation, evaluation_month, holiday, ts24_session, ts24_template, ts24_ticket; view kpi_report_priced), seed.sql, config.toml
├─ templates/                     file mẫu .xlsx gốc: report-WR.xlsx, report-MR.xlsx, report-QR.xlsx, report-YR.xlsx, doi-soat.xlsx, lich-lam-viec.xlsx, ke-hoach-nam.xlsx, danh-gia-nhan-vien.xlsx, ts24-ticket-mau.xlsx (đưa vào bản build Vercel qua outputFileTracingIncludes trong apps/web/next.config.ts)
├─ docs/                          architecture.md, adr/, specs/, superpowers/ (specs/, plans/ theo mốc), runbooks/, GLOSSARY.md
├─ .claude/rules/                 quy tắc cho Claude Code theo vùng code
├─ .github/workflows/             ci.yml (job `check`, job `desktop` Windows chỉ khi đổi `apps/desktop`/`packages/platform`); release-desktop.yml (tag `desktop-v*`, chờ duyệt, ADR-0020); backup.yml (sao lưu DB production hằng ngày, ADR-0017); restore.yml (phục hồi DB production, chạy tay, chờ duyệt, ADR-0018). Không có deploy.yml: Vercel tự deploy `main`. Ruleset: .github/rulesets/
├─ tests/                         test luật depcruise và phụ thuộc workspace
├─ scripts/                       backup-db.sh (pg_dump → mã hóa gpg, backup.yml gọi); fetch-backup.sh, restore-check.sh, restore-db.sh (lấy, nạp thử, nạp bản sao lưu, restore.yml gọi); row-counts.sql; test-restore.sh (`pnpm test:restore`)
├─ .dependency-cruiser.cjs  pnpm-workspace.yaml  turbo.json  package.json  .env.example
└─ CLAUDE.md
```

Bên trong một module nghiệp vụ (ví dụ `accounts`):

```
packages/core/src/policies/            permissions.ts (ma trận quyền dùng chung, ADR-0009) · *.test.ts
packages/core/src/modules/accounts/   account.service.ts · account.policy.ts · account.dto.ts · *.test.ts
packages/db/src/repositories/          user.repository.ts · team.repository.ts · kpi-team.repository.ts · work-schedule.repository.ts · evaluation.repository.ts · holiday.repository.ts · audit-log.repository.ts · *.db.test.ts
apps/web/src/app/api/v1/accounts/      route.ts · [id]/route.ts · [id]/status · [id]/password · transfer-head
apps/web/src/features/accounts/        AccountsScreen.tsx · AccountDialogs.tsx · RowMenu.tsx
```

Hồ sơ cá nhân (Mốc 7a): `apps/web/src/features/profile/` (`UserMenu.tsx`, `ProfileDialog.tsx`, `LogoutButton.tsx`). `UserMenu` (avatar + lời chào + họ tên) nằm đầu AppBar qua prop `userMenu` của `AppShell`; `(app)/layout.tsx` (lớp `app/`) truyền nó vào nên `components/` không import `features/`.

Ảnh đại diện (Mốc 7b, `docs/superpowers/specs/2026-12-01-moc-7b-avatar-design.md`): `packages/core/src/modules/avatars/` (`avatar.service.ts`, `avatar.policy.ts`), `packages/storage/src/`, route `apps/web/src/app/api/v1/me/avatar/` (`PUT`, `DELETE`) và `apps/web/src/app/api/v1/users/[id]/avatar/` (`GET`), `features/profile/` (`AvatarDialog.tsx`, `resize-image.ts`). File ở bucket private `avatars`, đường dẫn `<userId>/<avatarKey>.jpg`; trình duyệt chỉ xem qua API có phiên, không có URL công khai hay ký sẵn. `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` đọc khi cần: thiếu thì chỉ route ảnh báo lỗi.

Module `reports` (Mốc 6a, `docs/specs/bao-cao-wr-mr-qr.md`): `packages/core/src/modules/reports/` (`report.service.ts`, `report.policy.ts`, `report-cells.ts`, `reconcile.ts`, `reconcile-flags.ts`, `reconcile.service.ts`), `packages/xlsx-report/src/`, route `apps/web/src/app/api/v1/reports/[type]/` (`route.ts`, `notes`, `file`) và `apps/web/src/app/api/v1/reports/reconcile/` (`route.ts`, `file`), màn hình `apps/web/src/features/reports/` tại trang `/reports`.

Module `schedule` (Mốc 10a, `docs/specs/lich-lam-viec.md`): logic thuần ở `packages/shared/src/schedule/` (`build.ts` tạo lịch và tính lại từ tuần 1, `pm-assign.ts` xếp OFF chiều, `sync.ts` cập nhật nhân sự, `check.ts` kiểm luật, `peak.ts`), `packages/core/src/modules/schedule/` (`schedule.service.ts`, `schedule.policy.ts`, `schedule-file.ts`), `packages/db/src/repositories/work-schedule.repository.ts` (bảng `work_schedule`, mỗi tháng một dòng, `draft`/`published` jsonb, khóa lạc quan `version`), `packages/xlsx-report/src/schedule-*.ts`, route `apps/web/src/app/api/v1/schedules/[month]/` (`route.ts`, `draft`, `regenerate`, `recalculate`, `sync-people`, `publish`, `file`), màn hình `apps/web/src/features/schedule/` tại trang `/schedule`.

Kế hoạch năm trình CEO (`docs/superpowers/specs/2026-12-04-ke-hoach-nam-design.md`): logic thuần `packages/shared/src/schedule/year-plan.ts` (`yearPlanRows`, `yearPlanRange`, dùng lại `isSpecial`, `allowedDays` của `pm-assign.ts`), `packages/xlsx-report/src/year-plan-sheet.ts` (mẫu `templates/ke-hoach-nam.xlsx`), `ScheduleService.yearPlanFile` (quyền `schedule.edit`, không lưu DB), route `apps/web/src/app/api/v1/schedules/year-plan/[year]/` (`GET`), `features/schedule/YearPlanDialog.tsx`.

Ngày lễ và theo dõi báo cáo (Mốc 10b, `docs/superpowers/specs/2026-12-03-moc-10b-ngay-le-theo-doi-bao-cao-design.md`): bảng `holiday` (mỗi ngày một dòng, soft delete, chỉ Trưởng phòng ghi), `packages/db/src/repositories/holiday.repository.ts`, `packages/core/src/modules/holidays/` (`holiday.service.ts`, `holiday.policy.ts`), route `apps/web/src/app/api/v1/holidays/` (`GET`, `POST`, `DELETE`). Lịch đọc ngày lễ mỗi lần dựng, kiểm luật, hiển thị, xuất file (`schedule/schedule-inputs.ts`), không lưu vào `SchedulePlan`. Dòng "Tuần này": `packages/shared/src/schedule/my-week.ts`, `ScheduleService.myWeek`, route `apps/web/src/app/api/v1/schedules/my-week/`, `features/schedule/WeekLine.tsx` ở trang chủ và `/schedule`. Theo dõi báo cáo: `packages/shared/src/schedule/follow-up.ts`, `packages/core/src/modules/kpi/team-follow-up.ts` (`TeamKpiService.followUp`), route `apps/web/src/app/api/v1/teams/[id]/kpi/follow-up/`, `features/team/FollowUpCard.tsx` ngay dưới bộ chọn kỳ của `/team` (trước bảng team).

Kết nối TS24 (Mốc 11a, `docs/specs/ts24.md`, ADR-0012): `packages/core/src/integrations/ts24/` (`odoo-client.ts` gọi JSON-RPC của Odoo với `AbortSignal.timeout`, `session-crypto.ts` mã hóa AES-256-GCM), `packages/core/src/modules/ts24/` (`ts24-session.service.ts`, `ts24-template.service.ts`, `ts24.policy.ts`), logic thuần `packages/shared/src/ts24/template.ts`, `packages/db/src/repositories/ts24-session.repository.ts` và `ts24-template.repository.ts` (bảng `ts24_session` lưu `session_id` mã hóa, `ts24_template` mỗi người một Template cho mỗi loại `ticket`/`email`), route `apps/web/src/app/api/v1/ts24/` (`session`, `settings`, `templates/[kind]`, `search`), màn hình `apps/web/src/features/ts24/` tại trang `/ts24/settings`. `TS24_URL`, `TS24_DB`, `TS24_SESSION_KEY` đọc khi cần: thiếu thì chỉ route TS24 báo lỗi.

Tạo ticket từ ảnh (Mốc 11b, `docs/specs/ts24.md` mục "API (mốc 11b)"): `packages/core/src/modules/ts24/ts24-ticket.service.ts` (`Ts24TicketService`: lookup, create, close), `packages/db/src/repositories/ts24-ticket.repository.ts` (bảng `ts24_ticket`, ghi ngay sau create), logic thuần `packages/shared/src/ts24/ticket.ts`, route `apps/web/src/app/api/v1/ts24/partners/lookup`, `tickets`, `tickets/close`, màn hình `apps/web/src/features/ts24/images/` (`Ts24ImagesScreen`, `useTicketBatch`, `ticket-batch`, `prepare-image`, `useLeaveGuard`) tại trang `/ts24/images`, và `apps/web/src/features/ts24/Ts24LoginDialog.tsx` (đăng nhập TS24 khi lô gặp `TS24_AUTH`).

TS24 Helpdesk (Mốc 12a, `docs/superpowers/specs/2026-12-09-moc-12-ts24-helpdesk-design.md`, `docs/specs/ts24.md` mục "Mốc 12a"): mục "TS24 Helpdesk" trên rail (`/ts24` chuyển tới `/ts24/images`) và 5 tab con trên dock (`components/shell/nav.ts`); số ticket đang mở trên tab Đóng ticket qua prop `badges` của `AppShell` (`features/ts24/Ts24OpenBadge.tsx`, `useOpenCount.ts`). Route mới `apps/web/src/app/api/v1/ts24/options`, `tickets/mine`, `tickets/info`; `Ts24TemplateService.options`, `Ts24TicketService.mine` (`ts24-ticket-mine.ts`) và `info`; migration thêm `ts24_ticket.noi_dung` và `draft` (jsonb, null với ticket cũ). Giao diện: `features/ts24/OdooSelect.tsx` + `useOdooOptions.ts` (ô chọn nạp từ Odoo), `TemplateForm.tsx`, `TemplateField.tsx`, `TemplateSections.tsx`, `TemplateCard.tsx` (hai tab), `TemplateSummary.tsx`, `useLeaveGuard.ts` (dùng chung), `close/` (`Ts24CloseScreen`, `CloseList`, `useCloseTickets`, `close-batch`) tại trang `/ts24/close`. Logic thuần mới ở `packages/shared/src/ts24/` (`ts24AbbrevSchema`, `TS24_OPTION_FIELDS`, `ts24IsClosedStage`, `ts24Fold`).

Ticket từ Excel (Mốc 12b, `docs/specs/ts24.md` mục "Mốc 12b"): `packages/xlsx-report/src/read-sheet.ts` (`readFirstSheet`, đọc sheet đầu thành ma trận chuỗi), logic thuần `packages/shared/src/ts24/sheet.ts` (`ts24SheetRows`; `ts24Norm` xuất từ `ticket.ts`), `Ts24TicketService.readExcel` và `excelTemplate` (`packages/core/src/modules/ts24/ts24-ticket-excel.ts`), route `apps/web/src/app/api/v1/ts24/excel/ticket` (`POST`, body nhị phân .xlsx) và `ts24/excel/ticket/template` (`GET`, file mẫu `templates/ts24-ticket-mau.xlsx`). `POST tickets` nhận thêm `kind` (`image`/`excel`) và `autoClose`. Giao diện: `apps/web/src/features/ts24/excel/` (`Ts24TicketScreen`, `ExcelDropZone`, `ExcelTable`, `useExcelBatch`, `excel-status`) tại trang `/ts24/ticket`, dùng lại `ticket-batch` và `Ts24LoginDialog` của `images/`.
Email thông báo từ Excel (Mốc 12c, `docs/specs/ts24.md` mục "Mốc 12c: Email thông báo từ Excel"): `packages/shared/src/ts24/email.ts` (`TS24_EMAIL_RE`, `ts24MailMatch`, `ts24MailBody`, `ts24Company`, `ts24CreateEmailSchema`, câu báo `TS24_MAIL_UNSURE_MSG`, `TS24_NAME_ONLY_MSG`) và `ts24EmailSheetRows` trong `sheet.ts`; `packages/core/src/modules/ts24/ts24-ticket-email.ts` (`ts24FindPartners`, đọc Excel Email, `createEmail`) và `ts24-ticket-create.ts` (phần tạo ticket dùng chung: gọi Odoo, ghi `ts24_ticket`, đọc tên, đóng ticket) cho `Ts24TicketService.readEmailExcel`, `excelEmailTemplate`, `createEmail` (service nhận thêm `audit`; `AuditAction` `ts24.mail_send`), route `apps/web/src/app/api/v1/ts24/excel/email` (`POST`, body nhị phân .xlsx), `ts24/excel/email/template` (`GET`, file mẫu `templates/ts24-email-mau.xlsx`, có trong `outputFileTracingIncludes`) và `ts24/emails` (`POST`, mỗi dòng một lệnh), giao diện `apps/web/src/features/ts24/email/` (`Ts24EmailScreen`, `EmailTable`, `EmailDialogs`, `useEmailBatch`, `email-status`) tại trang `/ts24/email`. Liên hệ tìm hoặc tạo trước ticket; `mailed` là `true`/`false`/`null` (mất kết nối lúc `message_post` thì `null`, hiện `?`, không đóng ticket, không thêm dòng nháp, không gửi lại); lô chạy tuần tự.

Khung app kính mờ (Mốc 13a, `docs/superpowers/specs/2026-12-14-moc-13-glassy-ui-design.md`, mẫu `2026-12-14-moc-13-glassy-ui-mockup.html`): token kính (`--chrome`, `--panel`, `--card`, `--glass-strong`, `--blur`, `--rail-w`…) ở `apps/web/src/app/globals.css`; nền là ảnh `public/bg/wallpaper.webp` + lớp phủ `--veil`, kính của panel là `.panel-bg` vẽ `wallpaper-blur.webp` đã làm mờ sẵn (không `backdrop-filter`); font Inter qua `next/font/google`. `AppShell` dựng `.shell` (rộng `min(100% - 2*clamp(16px, 6vw, 140px), 1720px)`, cả trang cuộn): `TopBar` (AppBar: `UserMenu`, `CommandPalette` Ctrl+K, `ThemeMenu`), `SubDock` (tab con của mục đang mở theo `nav.ts`: cố định giữa đáy, ≤767px nằm dưới AppBar), `.frame` gồm `Rail` (tâm trên mép trái panel; ≤767px thành hàng cố định ở đáy) và `main.panel`, rồi `.toasts` (thông báo chung `notice`). `nav.ts` (`NAV_SECTIONS`, `sectionsFor`, `activeSection`, `isTabActive`) là nguồn chung cho rail, dock và bảng lệnh; `navFor`/`NAV_ITEMS` là nguồn lối tắt trang chủ. Ảnh chụp: `docs/superpowers/specs/moc-13-shots/13a/` (1920/1440/375, sáng/tối). App desktop mở cùng web này (Mốc 14a).

Trang nghiệp vụ kính (Mốc 13b, plan `docs/superpowers/plans/2026-12-15-moc-13b-glassy-pages.md`, mẫu `docs/superpowers/specs/2026-12-15-moc-13b-pages-mockup.html`): chỉ CSS trang (`apps/web/src/app/*.css`) theo "bộ bề mặt" ghi ở `apps/web/DESIGN.md` (card, bảng, ô nhập, cảnh báo, trạng thái dòng), không thêm class vào TSX; chip chọn `aria-pressed`/`aria-selected` và nút đỏ (`--red-strong`, `--on-red`) ở `controls.css`. Token cũ Mốc 8 đã xóa; `src/app/legacy-tokens.css.test.ts` chặn dùng lại. Ảnh chụp: `docs/superpowers/specs/moc-13-shots/13b/`.

Desktop Windows (Mốc 14a, `docs/superpowers/specs/2026-12-15-moc-14a-desktop-tauri-design.md`, ADR-0003): `apps/desktop` là vỏ Tauri 2 mở web, không đóng gói giao diện (bản release mở `https://ts24-htkh.vercel.app/`, bản debug `http://localhost:3000`). Rust: `src-tauri/src/lib.rs` (cửa sổ `main`, `on_navigation`/`on_new_window` chặn điều hướng lạ, `on_window_event` hỏi xác nhận trước khi đóng cửa sổ (hộp thoại native của plugin dialog), `open_external` chỉ `http`/`https`/`mailto`, lệnh `retry`), `nav.rs` (`web_url`, `classify`), `reach.rs` (kiểm mạng lúc mở bằng ureq + SChannel, 5 giây; lên thì mở web, xuống thì `src/offline.html`). Capability tách theo môi trường: `remote.json` (release, chỉ origin Vercel), `remote-dev.json` (chỉ `http://localhost:3000/*`), `local.json` (trang local, chỉ `allow-retry`); `tauri.conf.json` nạp `remote`+`local`, `tauri.dev.conf.json` nạp `remote-dev`+`local` và không có `devUrl`. JS của web chỉ có `dialog:allow-save` và `fs:allow-write-file`. `packages/platform`: `Platform.saveFile`, `webPlatform`, `tauriPlatform`, `getPlatform()`; `apps/web` `saveBlob` đi qua `getPlatform().saveFile` (đường tải file duy nhất đổi, giao diện giữ nguyên). CI: job `desktop` (`windows-latest`: fmt, clippy, test, build) chỉ chạy khi PR đổi `apps/desktop/**` hoặc `packages/platform/**`, không bắt buộc.

Phát hành desktop (Mốc 14b, `docs/superpowers/specs/2026-12-16-moc-14b-desktop-release-design.md`, ADR-0013): bản cài NSIS `currentUser` (không admin), không ký code, không MSIX/Store. Tự cập nhật bằng `tauri-plugin-updater` chỉ gọi từ Rust (`src-tauri/src/update.rs`: `decide`, `run_update`, hết giờ 5 giây, lỗi không chặn mở app, bản debug bỏ qua); cửa sổ mở trên `src/updating.html`, rồi cập nhật, rồi `reach::check`, rồi mở web hoặc `offline.html`. JS của web không có quyền `updater`/`process`. `.github/workflows/release-desktop.yml` build khi đẩy tag `desktop-vX.Y.Z`, ký gói cập nhật bằng khóa minisign (Environment `release-desktop`, chờ duyệt, ADR-0020), đăng GitHub Release kèm `latest.json` (endpoint `releases/latest/download/latest.json`). Tag phát hành desktop tách khỏi tag mốc `v*`. Vận hành: `docs/runbooks/phat-hanh-desktop.md`. Chưa kiểm trên máy thật: SmartScreen với bản updater tải, tự mở lại sau cài passive.

KPI Excel (plan `docs/superpowers/plans/2026-12-17-kpi-excel.md`, `docs/specs/kpi.md` mục "Excel"): logic thuần `packages/shared/src/kpi-import.ts` (`parsePastedTable`, `kpiImportRows`; hằng `KPI_TEMPLATE_EXAMPLE`, `KPI_EXCEL_MAX_BYTES` ở `kpi.ts`), `packages/xlsx-report/src/table-workbook.ts` (`buildTableWorkbook`: dựng xlsx nhiều sheet từ đầu, chữ luôn `inlineStr`), `packages/core/src/modules/kpi/` `kpi-excel.ts` (đọc file upload, file mẫu), `kpi-export.ts` (sheet xuất), `team-kpi-file.ts`; `KpiReportService.readExcel`, `excelTemplate`, `mineFile`, `TeamKpiService.reportFile`, `KpiTeamRepository.teamAllItems`. Route `apps/web/src/app/api/v1/kpi-reports/excel` (`POST`, body nhị phân .xlsx, không ghi DB), `kpi-reports/excel/template` (`GET`), `kpi-reports/mine/file` (`GET`), `teams/[id]/kpi/file` (`GET`, quyền `team.kpi.view`). Giao diện: `features/kpi/KpiImport.tsx` (dán, upload, tải file mẫu ở `/kpi`; `ConfirmDialog` có thêm `altLabel`/`onAlt`), `features/kpi/ExportButton.tsx` (nút Xuất Excel ở `/kpi/mine`, `/team`), `lib/api-client-kpi.ts`.

Chép dữ liệu Sheet (Mốc 15): đã chép xong một lần (tag `v0.15.0`), hệ thống cũ đã dừng; `tools/sheets-migration` và `readSheets` đã xóa (ADR-0016), code còn lấy lại được từ tag.

Chuyển động (`docs/superpowers/specs/2026-12-08-dong-bo-chuyen-dong-design.md`): token, keyframes và quy tắc giảm chuyển động gom ở `apps/web/src/app/motion.css` (nạp cuối). Vào trang: `AppShell` gắn `.content` theo đường dẫn với class `view-enter`; danh sách, biểu đồ, dòng báo gắn bằng bộ chọn CSS. Nút đang chạy dùng `components/BusyLabel.tsx` (vòng xoay + "Đang …", nút tự đặt `aria-busy`). Keyframes theo mẫu kính mờ (`rise`, `cardIn`, `rowIn`, `wordIn`, `popIn`, `railRise`, `dockIn`, `modalIn`, `toastIn`, `fade`); `PageHead` tách tiêu đề thành từng từ (`span.w`). Giảm chuyển động: chỉ mờ dần 200ms. Thư viện `motion` chỉ dùng cho chỉ báo trượt của rail/dock (`layoutId`) và toast thông báo chung trượt ra.

Chịu lỗi giao diện (GĐ 2, plan `docs/superpowers/plans/2026-12-22-impeccable-gd2-chiu-loi.md`, mẫu `docs/superpowers/specs/2026-12-22-gd2-chiu-loi-mockup.html`): `LoadError` dùng ở mọi màn tải dữ liệu; `ConfirmDialog`/`useConfirmAction` có `cancelLabel`, `highlight`, `alt` (nút phụ), `finalFocus`. KPI: `features/kpi/useKpiSend.ts` (kiểm dòng trước khi gửi, chỉ gửi dòng hợp lệ), `SentList.tsx`, `lib/line-list.ts` (gộp số dòng thành câu). TS24: `features/ts24/BatchNotice.tsx` (khung đang chạy và kết quả, dùng cho ba màn lô), `excel/ExcelFilter.tsx` (lọc theo nhóm kết quả), `excel/last-batch.ts` + `LastBatchCard.tsx` (nhớ dòng lỗi, chưa rõ và chưa gửi của lô gần nhất trong `localStorage`). Lịch: `features/schedule/useDirtyGuard.ts` (hỏi lưu nháp trước khi rời). KPI team: `FollowUp.last8Days` (ngày của từng chấm). Ảnh chụp: `docs/superpowers/specs/gd2-shots/`.

Module `evaluation` (`docs/specs/danh-gia-nhan-vien.md`): luật điểm thuần ở `packages/shared/src/evaluation.ts`, `packages/core/src/modules/evaluation/` (`evaluation.service.ts`, `evaluation-roster.ts` chia người vào bảng, `evaluation-view.ts` trạng thái và phần được xem, `evaluation-approve.ts` điều kiện duyệt và ảnh chụp, `evaluation.policy.ts`), `packages/db/src/repositories/evaluation.repository.ts` (bảng `staff_evaluation` mỗi người mỗi tháng một dòng, `evaluation_month` giữ việc gửi và bản đã duyệt; `version` ở cả dòng và tháng), `packages/xlsx-report/src/evaluation-*.ts` (mẫu `templates/danh-gia-nhan-vien.xlsx`), route `apps/web/src/app/api/v1/evaluations/[month]/` (`route.ts`, `rows`, `submit`, `people`, `approve`, `file`), màn hình `apps/web/src/features/evaluation/` tại trang `/evaluation` (mục riêng trên thanh bên, chỉ Trưởng phòng và Quản lý).

Hệ thiết kế (GĐ 3, plan `docs/superpowers/plans/2026-12-22-impeccable-gd3-he-thiet-ke.md`, mẫu `docs/superpowers/specs/2026-12-22-gd3-he-thiet-ke-mockup.html`): cỡ chữ `--fs-*` và bo góc `--r-*` khai báo ở `globals.css`, `src/app/scale-tokens.css.test.ts` chặn ghi px trong CSS trang (ngoại lệ ghi trong `apps/web/DESIGN.md`). `/team`: `FollowUpCard` nằm trước `TeamTable`, bảng từng người trong `details` (mở sẵn khi không có câu "Hôm nay" vì kỳ không chứa hôm nay, hoặc hôm nay là Chủ nhật, ngày lễ, cả team nghỉ); bảng thành viên sắp xếp được (`sortRows`, `aria-sort`). `TeamTable` nhận `hold`: ở khung chờ tới khi thẻ theo dõi tải xong (`onSettled`) để số không nhảy chỗ. `/schedule`: `HolidayPanel` gập trong `details` phía trên bảng, `ScheduleScreen` giữ trạng thái đóng, mở khi đổi tháng; `ScheduleTable` nhận `meId` để đánh dấu hàng của mình, từ 768px cuộn trong khung riêng `.sch-wrap` với hai hàng tiêu đề dính. `src/app/schedule-status.css.test.ts` chặn dùng `--red` ở trang lịch. Ảnh trước/sau: `docs/superpowers/specs/gd3-shots/`.

Điện thoại, bàn phím, hiệu năng (GĐ 4, plan `docs/superpowers/plans/2026-12-22-impeccable-gd4-dien-thoai-hieu-nang.md`): vùng chạm 44px trong khối `@media (max-width: 767px), (pointer: coarse)` cuối mỗi file CSS, `src/app/touch-target.css.test.ts` canh; `html` có `scroll-padding-bottom` để thanh cố định ở đáy không che ô đang focus. `features/schedule/useCellGrid.ts`: bảng lịch đang sửa là `role="grid"`, đổi `tabIndex` thẳng trên phần tử nên bấm phím không render lại bảng. `features/kpi/EntryRow.tsx` bọc `memo`: `updateRow` của `useKpiDraft` và `RowActions` của `KpiEntryScreen` phải giữ nguyên qua các lần render. Ảnh trước/sau: `docs/superpowers/specs/gd4-shots/`.

Hoàn thiện (GĐ 5, plan `docs/superpowers/plans/2026-12-22-impeccable-gd5-hoan-thien.md`, kết quả `docs/superpowers/specs/2026-12-22-impeccable-gd5-ket-qua.md`): dock và rail có `--chrome` riêng ở `shell.css` vì nằm đè panel sáng; `src/app/focus-contrast.css.test.ts` canh tương phản và vòng focus, `src/app/table-headers.test.ts` canh mọi `<table>` có tên và mọi `<th>` có `scope`. TS24: `features/ts24/BatchActions.tsx` (câu đếm dòng và nút tạo, dùng cho ba màn lô), `BatchNotice` nằm ngay trên bảng. Lịch: `ScheduleWarnings` luôn chiếm một hàng `.sch-state` (màn hẹp hai hàng), danh sách cảnh báo giữ chiều cao lúc vừa mở, nên sửa ô không đẩy bảng. `PeriodPicker` kiểm khoảng ngày bằng `kpiRangeSchema`, sai thì báo ở ô và không gọi `onChange`. `TeamKpiScreen` gộp lỗi của `FollowUpCard` và `TeamTable` thành một khối (`onSettled`, `onTeam`, `hide`, `reload`). Màn Ảnh đưa lỗi đóng ticket vào khung kết quả (`BatchNotice`); bảng Tổng quan phòng cho tên team xuống dòng ở ≤ 640px (`src/app/team-narrow.css.test.ts` canh). `useKpiDraft.addRows`, `replaceRows` gắn lỗi ô ngay khi thêm. `/kpi` nhận Ctrl+Enter ở mọi ô để gửi. `batchBlocked` (`BatchActions.tsx`) nêu lý do nút Tạo bị khóa. `.stale` (`team.css`) che số kỳ cũ khi chờ kỳ mới. `AppShell` có nút `.skip` đưa focus vào `main`. `AppShell` giữ chỗ dock bằng `.dock-hold` khi chưa có người dùng (màn hẹp). Bảng lịch gọn từ 1024px bằng CSS: ô mang `data-s` (chữ ngắn), chữ đủ vẫn trong DOM cho trình đọc; `PublishedHint.tsx` là nút tới tháng liền trước đã công bố; `RowMenu` nhận `trigger` để làm nút "Thêm" ở màn hẹp. Lô trước nạp lại được dòng chưa gửi (`useExcelBatch.restore`, `claimWaiting` trong `last-batch.ts`). Ảnh trước/sau: `docs/superpowers/specs/gd5-shots/`.

## 4. Luồng một request: nhân viên gửi báo cáo KPI

1. `features/kpi` gọi `apiClient.kpi.submit(rows)`.
2. `api/v1/kpi-reports/route.ts`: `requireUser()` → `parseVi(kpiSubmitSchema, body)` → `getContainer().kpiReportService.submit(user, rows)`.
3. `KpiReportService.submit`: `KpiPolicy.assert(actor, 'kpi.submit')` → kiểm từng dòng bằng `checkKpiRow` (shared) → mở transaction → `KpiReportRepository.insertMany` các dòng hợp lệ (lưu họ tên, team tại lúc gửi; `row_id` đã có thì bỏ qua) → commit. Không tính kỳ, không ghi `audit_log`.
4. Route trả `200` với `createdAt` và kết quả từng dòng (dòng lỗi không chặn dòng hợp lệ); lỗi cả lần gửi trả mã chuẩn (400/401/403).

## 5. Môi trường

| Môi trường | Web | Desktop | Database |
|---|---|---|---|
| Local | `turbo dev` | `pnpm --filter @ts24-htkh/desktop dev:desktop` → web local | `supabase start` |
| Preview | Vercel Preview (mỗi PR) | — | **dùng chung DB production** (chỉ xem, không thử ghi) |
| Production (từ 2026-12-17, ADR-0017) | Vercel `ts24-htkh` (`main`), `https://ts24-htkh.vercel.app` | bản cài NSIS mở URL production, một kênh qua GitHub Releases, tag `desktop-vX.Y.Z` | Supabase `ts24-htkh-staging` (ref `uakaccibucgboyhbzyzt`, tên giữ từ khi còn là staging); sao lưu `backup.yml` |

Không có môi trường staging riêng. Preview của PR dùng chung DB production: migration theo expand → contract (thêm trước khi push nhánh, bỏ sau khi merge), không thử thao tác ghi trên Preview, thử ghi bằng local.

Cấu hình và cách vận hành production: `docs/runbooks/production.md`. Khôi phục từ bản sao lưu (workflow Restore, ADR-0018): `docs/runbooks/khoi-phuc-backup.md`.
