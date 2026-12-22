#!/usr/bin/env bash
# Lấy một bản sao lưu từ GitHub, kiểm rồi giải mã.
# Vào: BACKUP (số lần chạy Backup hay Restore, hoặc tên file trong release nháp restore-upload),
#      BACKUP_GPG_PASSPHRASE, GITHUB_REPOSITORY, GH_TOKEN, OUT_DIR, EXPECTED_SHA256 (tùy chọn).
# Ra: "$OUT_DIR"/backup.dump (dữ liệu thật không mã hóa); name=..., sha256=... (của file .dump.gpg) vào GITHUB_OUTPUT.
# Vận hành: docs/runbooks/khoi-phuc-backup.md.
set -euo pipefail

: "${BACKUP_GPG_PASSPHRASE:?thiếu BACKUP_GPG_PASSPHRASE}"
: "${GITHUB_REPOSITORY:?thiếu GITHUB_REPOSITORY}"
: "${OUT_DIR:?thiếu OUT_DIR}"
backup="${BACKUP:-}"
dung() { echo "::error::$1" >&2; exit 1; }
ten='ts24-htkh-[0-9]{8}-[0-9]{4}'

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/tai"

if [[ "$backup" =~ ^[0-9]+$ ]]; then
  # Kèm event: PR từ fork cũng tạo được lần chạy mang tên backup.yml với artifact giả.
  run=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$backup" --jq '.path + " " + .event') || dung "Không thấy lần chạy này."
  [[ "$run" =~ ^\.github/workflows/(backup|restore)\.yml\ (schedule|workflow_dispatch)$ ]] ||
    dung "Đây không phải lần chạy của Backup hay Restore."
  gh run download "$backup" --repo "$GITHUB_REPOSITORY" --pattern 'ts24-htkh-*' --dir "$tmp/tai" ||
    dung "Không tải được bản sao lưu của lần chạy này: có thể đã quá 30 ngày."
elif [[ "$backup" =~ ^$ten\.(dump\.gpg|zip)$ ]]; then
  gh release download restore-upload --repo "$GITHUB_REPOSITORY" --pattern "$backup" --dir "$tmp/tai" ||
    dung "Không tải được file từ release nháp restore-upload: kiểm lại tên file và đã bấm Save draft chưa."
else
  dung "Ô backup phải là số lần chạy Backup, hoặc tên file dạng ts24-htkh-20261220-2207.dump.gpg (hay .zip). Tên bị đổi thì đặt lại rồi tải lên."
fi

if [[ "$backup" == *.zip ]]; then
  trong_zip=$(unzip -Z1 "$tmp/tai/$backup") || dung "Không đọc được file .zip."
  [[ "$trong_zip" =~ ^$ten\.dump\.gpg$ ]] || dung "File .zip phải chứa đúng một file .dump.gpg."
  unzip -p "$tmp/tai/$backup" "$trong_zip" > "$tmp/tai/$trong_zip" || dung "Không giải nén được file .zip."
fi

# gh đặt artifact trong thư mục con mang tên artifact.
file=$(find "$tmp/tai" -type f -name '*.dump.gpg')
[[ "$file" != *$'\n'* ]] ||
  dung "Lần chạy này có nhiều bản sao lưu (đã bấm Re-run): tải artifact cần dùng về máy, đưa lên release nháp restore-upload rồi điền tên file."
name=$(basename "$file" .dump.gpg)
[[ "$name" =~ ^$ten$ ]] || dung "Phải có đúng một file ts24-htkh-....dump.gpg."

sha256=$(sha256sum < "$file" | cut -d' ' -f1)
# Có biến mà rỗng cũng là lệch: không bỏ qua bước kiểm khi job trước không truyền được giá trị.
[ -z "${EXPECTED_SHA256+co}" ] || [ "$sha256" = "$EXPECTED_SHA256" ] ||
  dung "SHA-256 khác lúc kiểm tra: file đã bị thay. DB chưa bị đụng tới."

mkdir -p "$OUT_DIR"
gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 --output "$OUT_DIR/backup.dump" --decrypt "$file" \
  < <(printf '%s' "$BACKUP_GPG_PASSPHRASE") 2> /dev/null ||
  { rm -f "$OUT_DIR/backup.dump"; dung "Sai mật khẩu gpg hoặc file hỏng."; }

echo "Đã giải mã $name"
if [ -n "${GITHUB_OUTPUT:-}" ]; then printf 'name=%s\nsha256=%s\n' "$name" "$sha256" >> "$GITHUB_OUTPUT"; fi
