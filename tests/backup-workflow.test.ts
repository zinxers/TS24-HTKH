import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => {
  const url = new URL(path, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
};
const wf = read('../.github/workflows/backup.yml');
const sh = read('../scripts/backup-db.sh');

// Không có thư viện YAML trong repo: kiểm bằng văn bản như release-desktop-workflow.test.ts.
const block = (name: string) => wf.match(new RegExp(`^${name}:\\n((?:[ \\t]+.*\\n|\\n)*)`, 'm'))?.[1] ?? '';

const job = (name: string) => wf.match(new RegExp(`^ {2}${name}:\\n((?: {4}.*\\n|\\n)*)`, 'm'))?.[1] ?? '';

describe('backup.yml', () => {
  it('chạy 02:00 giờ Việt Nam hằng ngày và chạy tay được', () => {
    const on = block('on');
    expect(on).toMatch(/schedule:\n\s+- cron: '0 19 \* \* \*'/);
    expect(on).toContain('workflow_dispatch');
    expect(on).not.toMatch(/push|pull_request/);
  });
  it('GITHUB_TOKEN chỉ đọc repo, không chạy hai bản song song', () => {
    expect(block('permissions')).toBe('  contents: read\n\n');
    expect(wf).toMatch(/persist-credentials: false/);
    expect(job('backup')).not.toContain('permissions:');
    expect(wf).toMatch(/^concurrency:\n {2}group: backup\n {2}cancel-in-progress: false$/m);
  });
  it('giữ lịch không bị GitHub tắt: job riêng có quyền actions: write, không cầm secret, không chạy code repo', () => {
    const j = job('keepalive');
    expect(j).toContain("if: github.event_name == 'schedule'");
    expect(j).toMatch(/permissions:\n {6}actions: write\n/);
    expect(j).toContain('gh api -X PUT "repos/$GITHUB_REPOSITORY/actions/workflows/backup.yml/enable"');
    expect(j).not.toMatch(/secrets\.|uses:|needs:/);
  });
  it('mọi action ghim theo SHA (job này giữ DB URL và khóa mã hóa)', () => {
    const uses = wf.match(/uses: .*/g) ?? [];
    expect(uses).toHaveLength(2);
    for (const u of uses) expect(u).toMatch(/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
  });
  it('cài pg_dump 17 khớp server từ kho PGDG', () => {
    expect(wf).toContain('apt.postgresql.org');
    expect(wf).toContain('postgresql-client-17');
    // Runner có sẵn Postgres cũ: pg_wrapper có thể chọn bản đó; gọi thẳng bản 17.
    expect(wf).toContain('echo /usr/lib/postgresql/17/bin >> "$GITHUB_PATH"');
  });
  it('secret chỉ đi qua env của bước chạy script, không echo', () => {
    expect(wf).toMatch(/^ {10}DATABASE_URL: \$\{\{ secrets\.PROD_BACKUP_DATABASE_URL \}\}$/m);
    expect(wf).toMatch(/^ {10}BACKUP_GPG_PASSPHRASE: \$\{\{ secrets\.BACKUP_GPG_PASSPHRASE \}\}$/m);
    expect(wf.match(/secrets\./g)).toHaveLength(2);
    expect(wf).toContain('run: scripts/backup-db.sh');
    expect(wf).not.toMatch(/echo[^\n]*secrets\./);
  });
  it('chỉ đẩy file đã mã hóa, giữ 30 ngày, ghim action theo SHA', () => {
    expect(wf).toMatch(/uses: actions\/upload-artifact@[0-9a-f]{40} # v\d+\.\d+\.\d+\n/);
    expect(wf).toMatch(/^ {10}path: .*\.gpg\S*$/m);
    expect(wf).toMatch(/^ {10}retention-days: 30$/m);
    expect(wf).toMatch(/^ {10}if-no-files-found: error$/m);
    // Script lỗi thì bước upload bị bỏ qua: không đẩy file .gpg dở.
    expect(wf).not.toMatch(/if: (always\(\)|failure\(\)|\$\{\{ *always)/);
  });
});

describe('scripts/backup-db.sh', () => {
  it('dừng ở lỗi đầu tiên', () => {
    expect(sh).toMatch(/^set -euo pipefail$/m);
  });
  it('dump định dạng custom, schema public và lịch sử migration, qua session pooler', () => {
    expect(sh).toContain('pg_dump');
    expect(sh).toContain('--format=custom');
    expect(sh).toContain('--schema=public');
    expect(sh).toContain('--schema=supabase_migrations');
    expect(sh).not.toContain('6543');
  });
  it('kiểm dump đọc được, mã hóa gpg AES256 qua stdin, xóa bản thường', () => {
    expect(sh).toContain('pg_restore --list');
    expect(sh).toMatch(/gpg [^\n]*--symmetric[^\n]*--cipher-algo AES256[^\n]*--passphrase-fd 0/);
    expect(sh).toMatch(/\brm -f "\$plain"/);
    expect(sh).toContain("trap 'rm -f \"$plain\"' EXIT");
    expect(sh.indexOf('pg_restore --list')).toBeLessThan(sh.indexOf('gpg --batch'));
  });
  it('không đặt bí mật trong dòng lệnh', () => {
    expect(sh).not.toMatch(/--passphrase[ =]/);
    expect(sh).not.toMatch(/echo[^\n]*(DATABASE_URL|BACKUP_GPG_PASSPHRASE)/);
  });
});
