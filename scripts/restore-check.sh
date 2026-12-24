#!/usr/bin/env bash
# Nạp thử một bản sao lưu vào Postgres tạm mang schema hiện tại của production, in bảng so sánh số dòng.
# Vào: SOURCE_URL (production, chỉ đọc), TEMP_URL (Postgres trống), DUMP_FILE (dump custom đã giải mã),
#      COUNTS_FILE (file ghi số dòng sau nạp thử), BACKUP_NAME. Bảng Markdown ra GITHUB_STEP_SUMMARY hoặc stdout.
# Không ghi gì vào SOURCE_URL. Vận hành: docs/runbooks/khoi-phuc-backup.md.
set -euo pipefail

: "${SOURCE_URL:?thiếu SOURCE_URL}"
: "${TEMP_URL:?thiếu TEMP_URL}"
: "${DUMP_FILE:?thiếu DUMP_FILE}"
: "${COUNTS_FILE:?thiếu COUNTS_FILE}"
: "${BACKUP_NAME:?thiếu BACKUP_NAME}"
dung() { echo "::error::$1" >&2; exit 1; }
sql() { psql -X -q -At -F ' ' -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate --dbname="$@"; }
phien_ban='select version from supabase_migrations.schema_migrations order by 1'
tai_khoan="select id, status = 'active' and deleted_at is null, md5(password_hash) from public.app_user"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# stderr của lệnh nối production bị giấu: câu lỗi kết nối có thể chứa một phần mật khẩu.
{
  pg_dump --dbname="$SOURCE_URL" --schema=public --schema-only --no-owner --no-privileges --format=custom --file="$tmp/schema.dump" &&
    sql "$SOURCE_URL" --file="$(dirname "$0")/row-counts.sql" > "$tmp/hien-tai" &&
    sql "$SOURCE_URL" -c "$phien_ban" > "$tmp/mig-hien-tai" &&
    sql "$SOURCE_URL" -c "$tai_khoan" > "$tmp/tk-hien-tai"
} 2> /dev/null || dung "Không đọc được production."

# Policy RLS trong schema nhắc tới role ts24_app; pg_restore --schema không tự tạo schema.
# Tạo schema trước khi xóa, chung một transaction: TEMP_URL lỡ trỏ vào DB thật thì lỗi ngay, chưa xóa gì.
sql "$TEMP_URL" --single-transaction > /dev/null <<'SQL'
create schema supabase_migrations;
do $$ begin if not exists (select from pg_roles where rolname = 'ts24_app') then create role ts24_app nologin; end if; end $$;
drop schema public cascade;
SQL
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$TEMP_URL" "$tmp/schema.dump"
{
  pg_restore --no-owner --no-privileges --exit-on-error --schema=supabase_migrations --dbname="$TEMP_URL" "$DUMP_FILE" &&
    pg_restore --list "$DUMP_FILE" > "$tmp/muc-luc" &&
    sql "$TEMP_URL" -c "$phien_ban" > "$tmp/mig-sao-luu"
} 2> /dev/null || dung "Không đọc được bản sao lưu; production chưa bị đụng tới."

TARGET_URL="$TEMP_URL" "$(dirname "$0")/restore-db.sh" ||
  dung "Nạp thử không đạt: file hỏng hoặc không hợp với schema hiện tại; production chưa bị đụng tới."

# Dòng có ở file $1 mà không có ở file $2, nối bằng dấu cách.
chi_co() { awk 'FILENAME == ARGV[1] { co[$1]; next } !($1 in co) { printf "%s%s", cach, $1; cach = " " }' "$2" "$1"; }
awk '$4 == "TABLE" && $5 == "DATA" && $6 == "public" { print $7 }' "$tmp/muc-luc" > "$tmp/bang-sao-luu"
bang_moi=$(chi_co "$tmp/hien-tai" "$tmp/bang-sao-luu")
mig_thieu=$(chi_co "$tmp/mig-hien-tai" "$tmp/mig-sao-luu")
mig_thua=$(chi_co "$tmp/mig-sao-luu" "$tmp/mig-hien-tai")
# Log công khai: chỉ in số lượng tài khoản, không in id, email hay hash.
sql "$TEMP_URL" -c "$tai_khoan" > "$tmp/tk-sao-luu"
mo_lai=$(awk 'FILENAME == ARGV[1] { co[$1] = $2; next } $2 == "t" && co[$1] != "t" { n++ } END { print n + 0 }' "$tmp/tk-hien-tai" "$tmp/tk-sao-luu")
mat_khau_cu=$(awk 'FILENAME == ARGV[1] { co[$1] = $3; next } ($1 in co) && co[$1] != $3 { n++ } END { print n + 0 }' "$tmp/tk-hien-tai" "$tmp/tk-sao-luu")
{
  echo "Bản sao lưu: $BACKUP_NAME"
  echo
  echo '| Bảng | Production hiện tại | Trong bản sao lưu |'
  echo '|---|---:|---:|'
  awk 'NR == FNR { cu[$1] = $2; next } { printf "| %s | %s | %s |\n", $1, cu[$1], $2 }' "$tmp/hien-tai" "$COUNTS_FILE"
  echo
  echo 'Phiên đăng nhập và phiên TS24 không được phục hồi: mọi người đăng nhập lại.'
  echo
  if [ "$mo_lai" -gt 0 ]; then echo "**Cảnh báo:** $mo_lai tài khoản đang khóa hoặc đã xóa trên production sẽ hoạt động trở lại"; echo; fi
  if [ "$mat_khau_cu" -gt 0 ]; then echo "**Cảnh báo:** $mat_khau_cu tài khoản sẽ quay về mật khẩu cũ"; echo; fi
  if [ -n "$bang_moi" ]; then echo "**Cảnh báo:** bản sao lưu chưa có các bảng sau, phục hồi xong chúng sẽ rỗng: $bang_moi"; echo; fi
  if [ -n "$mig_thieu" ]; then echo "**Cảnh báo:** migration production có mà bản sao lưu chưa có: $mig_thieu"; echo; fi
  if [ -n "$mig_thua" ]; then echo "**Cảnh báo:** migration bản sao lưu có mà production chưa có: $mig_thua"; echo; fi
} > "$tmp/tom-tat"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then cat "$tmp/tom-tat" >> "$GITHUB_STEP_SUMMARY"; else cat "$tmp/tom-tat"; fi
