#!/usr/bin/env bash
# Kiểm các script phục hồi bằng dữ liệu giả: pnpm test:restore. Cần container của `pnpm supabase start`.
# DB local chỉ được đọc; mọi ca ghi chạy trong cụm Postgres tạm (cổng 55432) ở trong container đó.
# Máy Windows không có pg_dump nên phần DB chạy trong container (gọi lại chính file này với tham số "db").
set -euo pipefail
export MSYS_NO_PATHCONV=1

ok() { # ok "<tên ca>" <lệnh...>
  local name="$1"
  shift
  if "$@" > "$T/log" 2>&1; then echo "đạt: $name"; else
    echo "HỎNG: $name"
    cat "$T/log"
    exit 1
  fi
}
hong() { # Lệnh phải thoát khác 0; output để ở $T/out cho ca kiểm tiếp.
  if "$@" > "$T/out" 2>&1; then
    echo "lệnh phải lỗi mà lại thoát 0"
    return 1
  fi
  cat "$T/out"
}
co() { grep -qF -- "$1" "$T/out" || { echo "output thiếu: $1"; return 1; }; }

# ---------- Trong container ----------

NGUON=postgresql://postgres:postgres@localhost:5432/postgres
TAM=postgresql://postgres@localhost:55432

q() { psql -X -q -At -v ON_ERROR_STOP=1 "$TAM/$1" -c "$2"; }
dem() { psql -X -At -F ' ' -v ON_ERROR_STOP=1 "$1" -f scripts/row-counts.sql; }
# Dữ liệu thành md5; bỏ chú thích và khóa \restrict ngẫu nhiên của pg_dump. Bỏ hai bảng phiên: phục hồi luôn xóa chúng.
md5() { pg_dump --data-only --schema=public --exclude-table-data=public.user_session --exclude-table-data=public.ts24_session "$1" 2> /dev/null | sed -E '/^(--|\\(un)?restrict)/d' | md5sum; }
dich() { q postgres "drop database if exists $1" && q postgres "create database $1 template mau"; }
nap() { TARGET_URL="$TAM/$1" DUMP_FILE="$2" COUNTS_FILE="$T/counts" scripts/restore-db.sh; }

nap_tot() {
  dich a && nap a "$T/tot.dump" && diff "$T/nguon.counts" "$T/counts" && [ "$(md5 "$TAM/a")" = "$(cat "$T/nguon.md5")" ]
}
nap_lai() { nap a "$T/tot.dump" && diff "$T/nguon.counts" "$T/counts"; }
# DB a đang có dữ liệu: chạy lệnh phải lỗi và dữ liệu giữ nguyên.
giu_nguyen() {
  local truoc
  truoc=$(md5 "$TAM/a") && hong "$@" && [ "$truoc" = "$(md5 "$TAM/a")" ]
}
bo_phien() {
  dich s && nap s "$T/tot.dump" &&
    q s "insert into user_session (user_id, token_hash, expires_at) select id, 'x', now() + interval '1 day' from app_user limit 1;
      insert into ts24_session (user_id, session_id_enc, odoo_uid, odoo_login, odoo_name) select id, 'x', 1, 'x', 'x' from app_user limit 1" &&
    [ "$(q s 'select (select count(*) from user_session), (select count(*) from ts24_session)')" = '1|1' ] &&
    pg_dump --dbname="$TAM/s" --format=custom --schema=public --no-owner --no-privileges --file="$T/phien.dump" &&
    nap a "$T/phien.dump" && diff "$T/nguon.counts" "$T/counts" && [ "$(md5 "$TAM/a")" = "$(cat "$T/nguon.md5")" ]
}
cat_cut() {
  head -c $(($(stat -c %s "$T/tot.dump") / 2)) "$T/tot.dump" > "$T/cut.dump"
  giu_nguyen nap a "$T/cut.dump" && co 'Không đọc được bản sao lưu'
}
vi_pham() {
  q a 'alter table team add constraint no_x check (false) not valid' && giu_nguyen nap a "$T/tot.dump" &&
    q a 'alter table team drop constraint no_x' && co 23514 && co 'đã hoàn tác' &&
    q a 'select name from team union all select email from app_user' > "$T/nhay-cam" && [ -s "$T/nhay-cam" ] &&
    ! grep -Ff "$T/nhay-cam" "$T/out"
}
chi_schema() { giu_nguyen nap a "$T/schema.dump" && co P0002; }
lech_so_dong() {
  sed -E 's/^team .*/team 999/' "$T/nguon.counts" > "$T/lech"
  EXPECTED_COUNTS_FILE="$T/lech" hong nap a "$T/tot.dump" && co 'số dòng lệch' && co 'team 999' && ! co 'app_user' &&
    EXPECTED_COUNTS_FILE="$T/nguon.counts" nap a "$T/tot.dump"
}
tat_rls() {
  q a 'alter table holiday disable row level security' && hong nap a "$T/tot.dump" && co RLS && co holiday &&
    q a 'alter table holiday enable row level security'
}
url_sai() { # Mật khẩu chưa mã hóa URL làm libpq in một phần mật khẩu trong câu lỗi.
  TARGET_URL='postgresql://u:bimat/bimat@localhost:55432/a' DUMP_FILE="$T/tot.dump" COUNTS_FILE="$T/counts" hong scripts/restore-db.sh &&
    co 'Không kết nối được' && ! grep bimat "$T/out"
}

# restore-check.sh: "production" là database p trong cụm tạm, DB tạm của nó là t.
dung_production() {
  dich p && nap p "$T/tot.dump" && q p 'create schema supabase_migrations' &&
    pg_restore --no-owner --no-privileges --exit-on-error --schema=supabase_migrations --dbname="$TAM/p" "$T/tot.dump"
}
kiem() {
  q postgres 'drop database if exists t' && q postgres 'create database t' && : > "$T/tom-tat" &&
    SOURCE_URL="$TAM/p" TEMP_URL="$TAM/t" DUMP_FILE="$1" COUNTS_FILE="$T/counts" BACKUP_NAME=ts24-htkh-20261220-2207 \
      GITHUB_STEP_SUMMARY="$T/tom-tat" scripts/restore-check.sh
}
trong_tom_tat() { grep -qF -- "$1" "$T/tom-tat" || { echo "tóm tắt thiếu: $1"; cat "$T/tom-tat"; return 1; }; }
mo_lai_tai_khoan() {
  q p "set session_replication_role = replica;
    update app_user set status = 'locked' where id = (select id from app_user where status = 'active' and deleted_at is null order by id limit 1);
    update app_user set password_hash = 'khac' where id = (select id from app_user where status = 'active' and deleted_at is null order by id desc limit 1)" &&
    kiem "$T/tot.dump" > "$T/out" 2>&1 && trong_tom_tat 'mọi người đăng nhập lại' &&
    trong_tom_tat '**Cảnh báo:** 1 tài khoản đang khóa hoặc đã xóa' && trong_tom_tat '**Cảnh báo:** 1 tài khoản sẽ quay về mật khẩu cũ' &&
    q p "select email from app_user union select id::text from app_user union select password_hash from app_user where password_hash is not null" > "$T/nhay-cam" &&
    [ -s "$T/nhay-cam" ] && ! grep -Ff "$T/nhay-cam" "$T/out" "$T/tom-tat" && nap p "$T/tot.dump"
}
kiem_tot() {
  local p f
  # Runner chưa có role ts24_app: đổi tên role đang có để thấy script tự tạo.
  q postgres 'alter role ts24_app rename to ts24_app_cu' &&
    q p 'set session_replication_role = replica; delete from kpi_report where id in (select id from kpi_report limit 1)' && dem "$TAM/p" > "$T/truoc" &&
    p=$(awk '$1 == "kpi_report" { print $2 }' "$T/truoc") && f=$(awk '$1 == "kpi_report" { print $2 }' "$T/nguon.counts") &&
    kiem "$T/tot.dump" && [ "$p" != "$f" ] && trong_tom_tat "| kpi_report | $p | $f |" && trong_tom_tat ts24-htkh-20261220-2207 &&
    trong_tom_tat 'mọi người đăng nhập lại' &&
    diff "$T/nguon.counts" "$T/counts" && dem "$TAM/p" | diff "$T/truoc" - && ! grep 'Cảnh báo' "$T/tom-tat" &&
    [ "$(q postgres "select count(*) from pg_roles where rolname = 'ts24_app'")" = 1 ]
}
thieu_bang() {
  q p 'create table moi (id int); alter table moi enable row level security; insert into moi values (1)' && kiem "$T/tot.dump" &&
    trong_tom_tat '| moi | 1 | 0 |' && grep 'Cảnh báo.*moi' "$T/tom-tat" && q p 'drop table moi'
}
thua_bang() {
  q postgres 'create database cu template p' && q cu 'create table cu (id int); alter table cu enable row level security' &&
    pg_dump --format=custom --schema=public --schema=supabase_migrations --no-owner --no-privileges --file="$T/cu.dump" "$TAM/cu" &&
    hong kiem "$T/cu.dump" && co 'production chưa bị đụng tới'
}
lech_migration() {
  q p "insert into supabase_migrations.schema_migrations (version) values ('29990101000000')" && kiem "$T/tot.dump" &&
    grep 'Cảnh báo.*29990101000000' "$T/tom-tat"
}
nham_db() { # TEMP_URL lỡ trỏ vào DB thật
  local truoc
  truoc=$(dem "$TAM/p") &&
    SOURCE_URL="$TAM/p" TEMP_URL="$TAM/p" DUMP_FILE="$T/tot.dump" COUNTS_FILE="$T/counts" BACKUP_NAME=x hong scripts/restore-check.sh &&
    [ "$truoc" = "$(dem "$TAM/p")" ]
}

trong_container() {
  T="$PWD"
  initdb -A trust -U postgres -E UTF8 --locale=C -D "$T/pg" > /dev/null
  pg_ctl -D "$T/pg" -l "$T/pg.log" -o "-p 55432 -c listen_addresses=localhost -c unix_socket_directories=" -w start > /dev/null
  (
    export PGOPTIONS='-c default_transaction_read_only=on'
    pg_dump --dbname="$NGUON" --format=custom --schema=public --schema=supabase_migrations --no-owner --no-privileges --file="$T/tot.dump"
    pg_dump --dbname="$NGUON" --format=custom --schema=public --schema-only --no-owner --no-privileges --file="$T/schema.dump"
    # Phục hồi không nạp phiên: hai bảng phiên phải về 0, dù DB local đang có phiên.
    dem "$NGUON" | sed -E 's/^(user_session|ts24_session) .*/\1 0/' > "$T/nguon.counts"
    md5 "$NGUON" > "$T/nguon.md5"
  )
  export PGOPTIONS='-c client_min_messages=warning'
  q postgres 'create role ts24_app nologin'
  q postgres 'create database mau'
  q mau 'drop schema public cascade'
  pg_restore --no-owner --no-privileges --exit-on-error --dbname="$TAM/mau" "$T/schema.dump"

  ok 'nạp file tốt: khớp số dòng và nội dung' nap_tot
  ok 'nạp lần hai lên DB có dữ liệu: số dòng không đổi' nap_lai
  ok 'bản sao lưu có phiên: nạp xong hai bảng phiên rỗng' bo_phien
  ok 'file cắt cụt: dữ liệu cũ giữ nguyên' cat_cut
  ok 'vi phạm ràng buộc: hoàn tác, log chỉ có mã lỗi' vi_pham
  ok 'dump không có dữ liệu: hoàn tác' chi_schema
  ok 'số dòng khác dự kiến: đỏ, nêu bảng lệch' lech_so_dong
  ok 'bảng tắt RLS: đỏ, nêu tên bảng' tat_rls
  ok 'chuỗi kết nối sai: không in mật khẩu' url_sai

  dung_production
  ok 'nạp thử: bảng so sánh đúng, production không đổi' kiem_tot
  ok 'tài khoản khóa sau lúc sao lưu: cảnh báo số lượng, không lộ email' mo_lai_tai_khoan
  ok 'bản sao lưu thiếu bảng mới: đạt kèm cảnh báo' thieu_bang
  ok 'bản sao lưu có bảng production đã bỏ: đỏ' thua_bang
  ok 'lệch phiên bản migration: đạt kèm cảnh báo' lech_migration
  ok 'DB tạm trỏ nhầm vào DB thật: đỏ, dữ liệu giữ nguyên' nham_db
}

if [ "${1:-}" = db ]; then
  trong_container
  exit
fi

# ---------- Trên máy ----------

TEN=ts24-htkh-20261220-2207

ma_hoa() { gpg --batch --yes --pinentry-mode loopback --symmetric --cipher-algo AES256 --passphrase-fd 0 --output "$2" "$1" < <(printf '%s' "$3"); }
# Lệnh gh giả: ghi lại lời gọi; "api" trả $T/run, "run"/"release" chép file đã chuẩn bị vào --dir.
gh_gia() {
  mkdir -p "$T/bin" "$T/artifact/$TEN" "$T/release"
  cat > "$T/bin/gh" <<'GH'
#!/usr/bin/env bash
set -euo pipefail
echo "$*" >> "$T/goi"
lenh="$1"
while [ $# -gt 0 ]; do
  case "$1" in --dir) dir="$2" ;; --pattern) mau="$2" ;; esac
  shift
done
case "$lenh" in
  api) cat "$T/run" ;;
  run) cp -r "$T/artifact/." "$dir" ;;
  release) cp "$T/release/$mau" "$dir" ;;
esac
GH
  chmod +x "$T/bin/gh"
}
lay() { # lay <BACKUP> [mật khẩu]
  rm -rf "$T/ra" && : > "$T/goi" && : > "$T/github-output" &&
    PATH="$T/bin:$PATH" T="$T" BACKUP="$1" BACKUP_GPG_PASSPHRASE="${2:-mat khau giả}" GITHUB_REPOSITORY=a/b GH_TOKEN=x \
      OUT_DIR="$T/ra" GITHUB_OUTPUT="$T/github-output" scripts/fetch-backup.sh
}
lay_duoc() {
  lay "$1" && cmp "$T/goc.dump" "$T/ra/backup.dump" && grep -qx "name=$TEN" "$T/github-output" &&
    grep -qx "sha256=$(sha256sum < "$T/$TEN.dump.gpg" | cut -d' ' -f1)" "$T/github-output"
}
lay_hong() { hong lay "$@" && [ ! -e "$T/ra/backup.dump" ]; }
tu_artifact() {
  local wf
  for wf in backup restore; do
    echo ".github/workflows/$wf.yml workflow_dispatch" > "$T/run" && lay_duoc 123 || return 1
  done
}
sai_workflow() {
  local run
  # PR từ fork sửa được backup.yml và tự đẩy artifact cùng tên: chỉ nhận lần chạy theo lịch hoặc bấm tay.
  for run in '.github/workflows/ci.yml workflow_dispatch' '.github/workflows/backup.yml pull_request'; do
    echo "$run" > "$T/run" && lay_hong 123 && ! grep '^run download' "$T/goi" || return 1
  done
}
nhieu_artifact() { # Bấm Re-run một lần Restore: một lần chạy có hai bản sao lưu
  mkdir "$T/artifact/khac" && cp "$T/$TEN.dump.gpg" "$T/artifact/khac/ts24-htkh-20261220-2301.dump.gpg" &&
    echo '.github/workflows/restore.yml workflow_dispatch' > "$T/run" && lay_hong 123 && co 'nhiều bản sao lưu' && co restore-upload &&
    rm -r "$T/artifact/khac"
}
ten_sai() {
  local ten
  for ten in "$TEN (1).zip" ../x.dump.gpg 'a;id' "$TEN.dump" "$TEN.zip"$'\n'"::error::x" ''; do
    lay_hong "$ten" && co "$TEN.dump.gpg" && [ ! -s "$T/goi" ] || { echo "tên: $ten"; return 1; }
  done
}
sai_sha() { # Rỗng cũng là sai: job kiểm tra không truyền được SHA-256 thì phải dừng.
  EXPECTED_SHA256=abc lay_hong "$TEN.dump.gpg" && co 'SHA-256' && EXPECTED_SHA256= lay_hong "$TEN.dump.gpg" && co 'SHA-256'
}
sai_mat_khau() { lay_hong "$TEN.dump.gpg" sai && co 'Sai mật khẩu gpg hoặc file hỏng'; }
zip_hai_file() {
  cp "$T/$TEN.dump.gpg" "$T/khac.dump.gpg" && rm -f "$T/release/$TEN.zip" &&
    zip -qj "$T/release/$TEN.zip" "$T/$TEN.dump.gpg" "$T/khac.dump.gpg" && lay_hong "$TEN.zip"
}

kiem_lay_file() {
  export GNUPGHOME="$T/gnupg"
  mkdir "$GNUPGHOME"
  chmod 700 "$GNUPGHOME" 2> /dev/null || true # Windows không đổi được quyền
  gh_gia
  head -c 100000 /dev/urandom > "$T/goc.dump"
  ma_hoa "$T/goc.dump" "$T/$TEN.dump.gpg" 'mat khau giả' 2> /dev/null
  cp "$T/$TEN.dump.gpg" "$T/artifact/$TEN/"
  cp "$T/$TEN.dump.gpg" "$T/release/"

  ok 'lấy từ artifact của Backup và Restore' tu_artifact
  ok 'lần chạy của workflow khác hay của PR: từ chối, không tải' sai_workflow
  ok 'lần chạy có nhiều bản sao lưu: dừng, chỉ cách làm tiếp' nhieu_artifact
  ok 'tên file sai mẫu: từ chối trước khi gọi gh' ten_sai
  ok 'lấy file .dump.gpg từ release nháp' lay_duoc "$TEN.dump.gpg"
  if command -v zip > /dev/null && command -v unzip > /dev/null; then
    zip -qj "$T/release/$TEN.zip" "$T/$TEN.dump.gpg"
    ok 'lấy file .zip từ release nháp' lay_duoc "$TEN.zip"
    ok 'zip chứa hai file: từ chối' zip_hai_file
  elif [ "${CI:-}" = true ]; then
    echo 'HỎNG: CI phải có zip và unzip'
    exit 1
  else
    echo 'bỏ qua: hai ca .zip (máy không có zip, unzip)'
  fi
  ok 'SHA-256 khác lúc kiểm: dừng, không giải mã' sai_sha
  ok 'sai mật khẩu gpg: báo rõ, không để lại file' sai_mat_khau
}

cd "$(dirname "$0")/.."
T=$(mktemp -d)
R=
C=supabase_db_ts24-htkh
don() {
  GNUPGHOME="$T/gnupg" gpgconf --kill gpg-agent > /dev/null 2>&1 || true
  rm -rf "$T"
  [ -n "$R" ] || return 0
  docker exec -u postgres "$C" pg_ctl -D "$R/pg" -m immediate stop > /dev/null 2>&1 || true
  docker exec -u root "$C" rm -rf "$R"
}
trap don EXIT

kiem_lay_file
R=$(docker exec -u postgres "$C" mktemp -d)
docker cp -q scripts "$C:$R/scripts"
docker exec -u postgres -w "$R" "$C" bash scripts/test-restore.sh db
