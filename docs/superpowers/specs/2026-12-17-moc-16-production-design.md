# Mốc 16: nâng môi trường staging thành production

- Ngày: 2026-12-17 · Trạng thái: đã duyệt 2026-12-17
- Nguồn: ADR-0002 (backup 3 lớp), ADR-0005 (lộ trình chuyển hẳn), ADR-0016, `docs/runbooks/staging.md`.

## 1. Mục đích

Hệ thống cũ HTKH-KPI đã dừng 2026-12-17; dữ liệu thật đã chép (Mốc 15, `v0.15.0`). Môi trường đang gọi là "staging"
(Supabase `ts24-htkh-staging`, Vercel `ts24-htkh`) đã chứa dữ liệu và người dùng thật. Người dùng đã chọn **nâng chính
môi trường này thành production**, không dựng project mới.

Thành công: tài liệu gọi đúng tên production; có bản sao lưu DB hằng ngày, mã hóa, khôi phục thử được vào DB local;
gắn `v1.0.0` sau khi bản sao lưu đầu tiên chạy thành công.

## 2. Sự thật đã kiểm (2026-12-17)

| Mục | Giá trị | Cách kiểm |
|---|---|---|
| Postgres production | 17.12 (engine 17) | Supabase MCP `get_project`, `select version()` |
| Dung lượng DB | 39 MB | `pg_database_size` |
| Repo GitHub | `zinxers/TS24-HTKH` **public** | `gh repo view` |
| Gói Supabase | free: không có bản sao lưu tải về | runbook staging |

Hệ quả của repo public: artifact GitHub Actions **ai có tài khoản GitHub cũng tải được**. Dump chứa họ tên, email,
hash mật khẩu, phiên TS24 mã hóa. Vì vậy dump **bắt buộc mã hóa** trước khi đẩy lên.

## 3. Không làm, không được xảy ra

Không làm:
- Không tạo Supabase/Vercel project mới, không đổi biến môi trường Vercel, không đổi tên project Supabase.
- Không dựng `deploy.yml`: Vercel tự deploy `main`; migration vẫn chạy tay theo runbook.
- Không sao lưu file Storage (bucket `avatars`): ảnh đại diện người dùng tự đặt lại được. Ghi rõ trong runbook.
- Không dựng `tools/backup-verify` (kiểm tự động hằng tháng): thay bằng bước thử khôi phục tay trong runbook.
- Không đổi luật depcruise.

Không được xảy ra:
- Secret hay dữ liệu thật in ra log, nằm trong repo, hay nằm trong artifact không mã hóa.
- Workflow ghi vào DB production.
- Claude nhập hay nhìn thấy giá trị secret (người dùng tự thêm vào GitHub Secrets).

## 4. Thiết kế

### 4.1. Tài liệu

- `docs/runbooks/staging.md` → `docs/runbooks/production.md` (`git mv`). Giữ ref `uakaccibucgboyhbzyzt`, Vercel `ts24-htkh`,
  URL `https://ts24-htkh.vercel.app`; bỏ câu "chỉ chứa dữ liệu giả"; mục "Dữ liệu giả" và "Dựng lại" sửa cho đúng
  production (không nạp dữ liệu giả, dựng lại = khôi phục từ backup). Thêm mục "Sao lưu".
- Sửa mọi link `staging.md` (ADR-0012, `architecture.md`, CLAUDE.md nếu có). Spec/plan cũ trong `docs/superpowers/` giữ
  nguyên làm lịch sử.
- `docs/architecture.md` mục 5: Production = project hiện tại; bỏ dòng Staging riêng. Preview của PR **dùng chung DB
  production** (Vercel Preview đang trỏ cùng `DATABASE_URL`). Rủi ro và cách giảm:
  - Migration chỉ theo expand → contract: thêm trước khi push nhánh, bỏ sau khi merge (đã có trong runbook).
  - Không thử thao tác ghi (gửi KPI, sửa tài khoản, tạo ticket TS24) trên Preview: mọi thao tác ghi là ghi dữ liệu thật.
  - Muốn thử ghi: dùng local (`supabase start`).
- Cây thư mục: `backup.yml` bỏ nhãn "(chưa dựng)"; `deploy.yml` ghi "không dựng, Vercel tự deploy `main`".
- `.claude/rules/ci-cd.md`: sửa mô tả `deploy.yml`/`backup.yml` cho khớp thực tế. CLAUDE.md đoạn tag `v*`: bỏ lưu ý
  "tag `v*` kích hoạt deploy production" vì không có `deploy.yml`; tag mốc `v*` không kích hoạt workflow nào.

### 4.2. CLAUDE.md và ADR

- CLAUDE.md "Quan hệ với hệ thống cũ": hệ thống cũ đã dừng 2026-12-17, dữ liệu đã chép (Mốc 15); repo cũ và Sheet chỉ
  tham khảo, giữ chỉ đọc ít nhất 1 kỳ (tới 2027-01-15); vẫn không sửa, không push, không deploy repo cũ.
- ADR-0017 "Dùng môi trường staging làm production, chuyển hẳn": bối cảnh, quyết định, rủi ro Preview dùng chung DB,
  backup mã hóa vì repo public, phương án đã cân nhắc (dựng project mới).
- ADR-0005: trạng thái "Đã hoàn tất 2026-12-17"; ghi bước 3 (chạy song song trọn 1 kỳ) đã bỏ qua theo quyết định người
  dùng, xem ADR-0017.

### 4.3. `.github/workflows/backup.yml`

- Kích hoạt: `schedule` hằng ngày 02:00 giờ Việt Nam (`cron: '0 19 * * *'` UTC) và `workflow_dispatch`.
- `permissions: {}` (workflow không cần quyền `GITHUB_TOKEN` ngoài đọc repo công khai; `upload-artifact` dùng token
  runtime riêng). `concurrency` không chạy hai bản cùng lúc.
- Logic nằm trong `scripts/backup-db.sh` để chạy thử được trên DB local trước khi chạy production. Bước:
  1. Workflow cài `postgresql-client-17` từ kho apt chính thức PGDG (runner Ubuntu có bản cũ hơn). `gpg` có sẵn.
  2. `pg_dump --format=custom --schema=public --schema=supabase_migrations --no-owner --no-privileges` qua session pooler
     `aws-1-ap-southeast-1.pooler.supabase.com:5432`, user `ts24_backup.uakaccibucgboyhbzyzt` (runner có thể không có
     IPv6; transaction pooler 6543 không dùng được cho `pg_dump`). Chuỗi kết nối chỉ từ secret `PROD_BACKUP_DATABASE_URL`
     qua biến môi trường, không đặt trong dòng lệnh, không `echo`.
  3. Kiểm `pg_restore --list` đọc được file (dump hỏng thì job đỏ).
  4. In số dòng từng bảng `public` ra log (chỉ tên bảng và con số) để đối chiếu khi khôi phục.
  5. Mã hóa `gpg --symmetric --cipher-algo AES256`, mật khẩu từ secret `BACKUP_GPG_PASSPHRASE` qua stdin. Người dùng
     giữ thêm một bản mật khẩu ngoài GitHub (trình quản lý mật khẩu): GitHub không cho đọc lại secret, mất mật khẩu là
     mất mọi bản sao lưu. Rủi ro đã chấp nhận: lộ cả hai secret thì lộ bản sao lưu.
  6. Xóa file dump chưa mã hóa; `upload-artifact` chỉ file `.dump.gpg`, `retention-days: 30`,
     tên `ts24-htkh-<UTC yyyymmdd-HHMM>`.
- Thất bại: GitHub gửi email cho chủ repo (mặc định của Actions). Không thêm kênh báo khác.
- Lưu ý vận hành: GitHub tắt workflow `schedule` của repo public sau 60 ngày repo không có commit; runbook ghi cách bật lại.
- Test `tests/backup-workflow.test.ts` (cùng kiểu `release-desktop-workflow.test.ts`, kiểm bằng văn bản): có `schedule` +
  `workflow_dispatch`; cổng 5432 không 6543; `postgresql-client-17`; `gpg --symmetric`; `upload-artifact` chỉ file `.gpg`,
  `retention-days: 30`; secret chỉ qua `env`; không `echo` secret; `permissions` tối thiểu. Script thử thật trên DB local.

### 4.4. Runbook khôi phục `docs/runbooks/khoi-phuc-backup.md`

1. Tải artifact (Actions → Backup → run → Artifacts) hoặc `gh run download`.
2. Giải mã: `gpg --decrypt -o ts24.dump ts24.dump.gpg` (nhập mật khẩu sao lưu).
3. **Thử khôi phục vào local** (bắt buộc sau lần chạy đầu và mỗi tháng): `pnpm supabase start`, tạo DB tạm
   `restore_check`, `pg_restore --no-owner --no-privileges -d restore_check`, so số dòng với log của run.
4. Khôi phục thật (sự cố mất dữ liệu): project Supabase mới hoặc project cũ đã trống, chạy migration theo runbook
   production, `pg_restore --data-only` (lệnh cụ thể kiểm trên local trong lúc làm plan).
5. Xóa file `.dump` chưa mã hóa trên máy sau khi xong.

### 4.5. Tag `v1.0.0`

Sau khi PR merge, người dùng tạo role, thêm secret, chạy `workflow_dispatch` thành công, thử khôi phục local khớp số dòng:
đề xuất `git tag -a v1.0.0 -m "Mốc 16: chuyển hẳn, production"` lên merge commit. Chỉ push khi người dùng đồng ý.

## 5. Quyết định của người dùng (2026-12-17)

1. Hạn lưu artifact: **30 ngày**.
2. Mã hóa: **gpg mật khẩu đối xứng** (secret `BACKUP_GPG_PASSPHRASE`).
3. Role kết nối: **role riêng `ts24_backup` chỉ đọc**. Người dùng tự chạy trong SQL Editor production (Claude không thấy
   mật khẩu): `create role ts24_backup login bypassrls password '<mật khẩu>'; grant pg_read_all_data to ts24_backup;`
   Đã kiểm: `postgres` có `rolbypassrls`, `rolcreaterole` và quyền admin trên `pg_read_all_data`. `bypassrls` cần vì mọi
   bảng `public` bật RLS chỉ cho `ts24_app`; `pg_dump` báo lỗi nếu role bị RLS chặn. Role không có quyền ghi. Role không
   nằm trong migration (mật khẩu không vào repo); runbook production ghi cách tạo và đổi mật khẩu.
4. Giờ chạy: **02:00 giờ Việt Nam**.

## 6. Chưa kiểm / giả định

- [Giả định] Runner GitHub `ubuntu-latest` kết nối được session pooler qua IPv4.
- [Giả định] Supabase không chặn IP GitHub (không có allowlist IP đang bật).
- Lớp backup thứ 2, 3 trong ADR-0002 (lưu nơi khác, giữ 4 tuần/12 tháng) chưa làm; ghi vào ADR-0017 là nợ.
