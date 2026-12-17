#!/usr/bin/env bash
# Sao lưu DB production: pg_dump → kiểm đọc được → in số dòng → mã hóa gpg → xóa bản thường.
# Vào: DATABASE_URL (session pooler 5432, role ts24_backup), BACKUP_GPG_PASSPHRASE, OUT_DIR (mặc định ./backup).
# Ra: "$OUT_DIR"/ts24-htkh-<UTC yyyymmdd-HHMM>.dump.gpg; ghi name=... vào GITHUB_OUTPUT nếu có.
# Vận hành và khôi phục: docs/runbooks/production.md mục 6, docs/runbooks/khoi-phuc-backup.md.
set -euo pipefail

: "${DATABASE_URL:?thiếu DATABASE_URL}"
: "${BACKUP_GPG_PASSPHRASE:?thiếu BACKUP_GPG_PASSPHRASE}"
out_dir="${OUT_DIR:-backup}"
name="ts24-htkh-$(date -u +%Y%m%d-%H%M)"
plain="$out_dir/$name.dump"
mkdir -p "$out_dir"
trap 'rm -f "$plain"' EXIT

pg_dump --dbname="$DATABASE_URL" --format=custom --schema=public --schema=supabase_migrations \
  --no-owner --no-privileges --file="$plain"

# Dump hỏng hay rỗng thì dừng ở đây, không đẩy bản vô dụng.
pg_restore --list "$plain" > /dev/null

echo "Số dòng từng bảng public (đối chiếu khi khôi phục):"
psql --dbname="$DATABASE_URL" --no-psqlrc --tuples-only --no-align --field-separator=' ' --command="
  select table_name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text
  from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"

# Mật khẩu qua stdin (printf là lệnh có sẵn của bash, không hiện trong danh sách tiến trình).
gpg --batch --yes --pinentry-mode loopback --symmetric --cipher-algo AES256 --passphrase-fd 0 --output "$plain.gpg" "$plain" \
  < <(printf '%s' "$BACKUP_GPG_PASSPHRASE")
rm -f "$plain"

echo "Đã tạo $plain.gpg ($(du -h "$plain.gpg" | cut -f1))"
if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "name=$name" >> "$GITHUB_OUTPUT"; fi
