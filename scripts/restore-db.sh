#!/usr/bin/env bash
# Nạp dữ liệu public của một bản sao lưu vào DB đích trong một transaction: nạp đủ, hoặc giữ nguyên dữ liệu cũ.
# Không nạp phiên đăng nhập và phiên TS24.
# Vào: TARGET_URL, DUMP_FILE (dump custom đã giải mã), COUNTS_FILE (file ghi số dòng sau khi nạp),
#      EXPECTED_COUNTS_FILE (tùy chọn, số dòng phải khớp). DB đích phải có sẵn schema.
# Log của repo public ai cũng xem được: giấu stderr có thể kèm dữ liệu hay chuỗi kết nối, psql chỉ in mã lỗi.
# Vận hành: docs/runbooks/khoi-phuc-backup.md.
set -euo pipefail

: "${TARGET_URL:?thiếu TARGET_URL}"
: "${DUMP_FILE:?thiếu DUMP_FILE}"
: "${COUNTS_FILE:?thiếu COUNTS_FILE}"
loi() { echo "::error::$1" >&2; }
psql_dich() { psql -X -q -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate -v SHOW_CONTEXT=never --dbname="$TARGET_URL" "$@"; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# Câu lỗi kết nối của libpq có thể chứa một phần mật khẩu, GitHub không che được.
psql_dich -c 'select 1' > /dev/null 2>&1 || { loi "Không kết nối được DB đích."; exit 1; }

pg_restore --data-only --schema=public --file="$tmp/data.sql" "$DUMP_FILE" 2> /dev/null ||
  { loi "Không đọc được bản sao lưu; DB đích chưa bị đụng tới."; exit 1; }

# Ghép đủ file rồi mới nạp: nối ống mà hỏng giữa chừng thì psql vẫn commit phần đã nhận.
{
  # set local: pooler có thể dùng lại phiên, không để trigger và khóa ngoại tắt sau transaction.
  echo "set local session_replication_role = replica;"
  echo "do \$\$ begin execute (select 'truncate ' || string_agg(format('public.%I', tablename), ', ') || ' restart identity cascade' from pg_tables where schemaname = 'public'); end \$\$;"
  cat "$tmp/data.sql"
  # Phiên trong bản sao lưu có thể đã bị thu hồi sau lúc sao lưu: xóa, mọi người đăng nhập lại.
  echo "delete from public.user_session; delete from public.ts24_session;"
  # Dump đúng định dạng nhưng không có dữ liệu: hoàn tác thay vì để DB trống.
  echo "do \$\$ begin if not exists (select from public.app_user) then raise exception using errcode = 'P0002'; end if; end \$\$;"
} > "$tmp/load.sql"
psql_dich --single-transaction --file="$tmp/load.sql" > /dev/null ||
  { loi "Nạp dữ liệu lỗi, đã hoàn tác; dữ liệu cũ giữ nguyên."; exit 1; }

hong=0
psql_dich -At -F ' ' --file="$(dirname "$0")/row-counts.sql" > "$COUNTS_FILE" ||
  { loi "Đã nạp nhưng không đếm được số dòng để kiểm."; exit 1; }
if [ -n "${EXPECTED_COUNTS_FILE:-}" ] && ! diff -u "$EXPECTED_COUNTS_FILE" "$COUNTS_FILE" > "$tmp/lech"; then
  loi "Đã nạp nhưng số dòng lệch: có thể còn người đang ghi. Bảng lệch (- dự kiến, + thực tế):"
  grep '^[-+][^-+]' "$tmp/lech" >&2
  hong=1
fi
tat_rls=$(psql_dich -At -c "select string_agg(relname, ', ' order by relname) from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity") ||
  { loi "Đã nạp nhưng không kiểm được RLS."; exit 1; }
if [ -n "$tat_rls" ]; then
  loi "Đã nạp nhưng có bảng đang tắt RLS: $tat_rls"
  hong=1
fi
exit "$hong"
