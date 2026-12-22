import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => {
  const url = new URL(path, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
};
const wf = read('../.github/workflows/restore.yml');
const backup = read('../.github/workflows/backup.yml');

// Không có thư viện YAML trong repo: kiểm bằng văn bản như backup-workflow.test.ts.
const block = (name: string) => wf.match(new RegExp(`^${name}:\\n((?:[ \\t]+.*\\n|\\n)*)`, 'm'))?.[1] ?? '';
const job = (name: string) => block('jobs').match(new RegExp(`^ {2}${name}:\\n((?: {4}.*\\n|\\n)*)`, 'm'))?.[1] ?? '';
/** Nội dung mọi khối `run:`, cả dạng một dòng lẫn `run: |`. */
const runs = [...wf.matchAll(/^( *)(?:- )?run: (?:\|\n((?:\1 {2,}.*\n|\n)*)|(.*)\n)/gm)].map((m) => m[2] ?? m[3] ?? '');

const jobs = { check: job('check'), restore: job('restore') };

describe('restore.yml', () => {
  it('chỉ chạy bằng tay, bắt buộc điền bản sao lưu và chữ xác nhận', () => {
    const on = block('on');
    expect(on.match(/^ {2}\S+:/gm)).toEqual(['  workflow_dispatch:']);
    expect(on.match(/^ {6}\S+:/gm)).toEqual(['      backup:', '      confirm:']);
    expect(on.match(/^ {8}required: true$/gm)).toHaveLength(2);
  });
  it('không chạy hai lần cùng lúc, không hủy lần đang ghi', () => {
    expect(wf).toMatch(/^concurrency:\n {2}group: restore\n {2}cancel-in-progress: false$/m);
  });
  it('chỉ có hai job Kiểm tra và Phục hồi', () => {
    expect(block('jobs').match(/^ {2}\S+:$/gm)).toEqual(['  check:', '  restore:']);
    expect(jobs.check).toMatch(/^ {4}name: Kiểm tra$/m);
    expect(jobs.restore).toMatch(/^ {4}name: Phục hồi$/m);
  });
  it('quyền GITHUB_TOKEN đặt ở từng job, vừa đủ đọc artifact và release nháp', () => {
    expect(wf).toMatch(/^permissions: \{\}$/m);
    for (const j of Object.values(jobs)) {
      const permissions = j.match(/^ {4}permissions:\n((?: {6}.*\n)*)/m)?.[1] ?? '';
      expect(permissions.replace(/ *#.*/g, '').trim().split(/\n\s*/).sort()).toEqual(['actions: read', 'contents: write']);
      expect(j).toMatch(/persist-credentials: false/);
      expect(j).toMatch(/^ {4}timeout-minutes: 20$/m);
    }
  });
  it('cả hai job chỉ chạy trên main và khi gõ đúng chữ xác nhận', () => {
    for (const j of Object.values(jobs)) {
      expect(j).toMatch(/^ {4}if: github\.ref == 'refs\/heads\/main' && inputs\.confirm == 'ts24-htkh'$/m);
    }
  });
  it('phục hồi chờ kiểm tra xong và chờ người duyệt', () => {
    expect(jobs.restore).toMatch(/^ {4}needs: check$/m);
    expect(jobs.restore).toMatch(/^ {4}environment: production-restore$/m);
    expect(jobs.check).not.toContain('environment:');
  });
  it('khóa ghi production chỉ có ở bước nạp của job phục hồi', () => {
    expect(wf.match(/PROD_RESTORE_DATABASE_URL/g)).toHaveLength(1);
    expect(jobs.restore).toMatch(/TARGET_URL: \$\{\{ secrets\.PROD_RESTORE_DATABASE_URL \}\}/);
  });
  it('ô nhập và secret chỉ đi qua env, không dùng services (GitHub in log container)', () => {
    expect(runs.length).toBeGreaterThan(6);
    for (const run of runs) expect(run).not.toMatch(/\$\{\{/);
    expect(wf).not.toMatch(/^\s*services:/m);
    expect(wf).not.toMatch(/always\(\)|failure\(\)|continue-on-error/);
  });
  it('nạp thử vào Postgres tạm chỉ mở trong runner', () => {
    expect(jobs.check).toContain('-p 127.0.0.1:55432:5432');
    expect(jobs.check).toMatch(/SOURCE_URL: \$\{\{ secrets\.PROD_BACKUP_DATABASE_URL \}\}/);
    expect(jobs.check).toMatch(/TEMP_URL: postgresql:\/\/postgres@127\.0\.0\.1:55432\/postgres$/m);
  });
  it('phục hồi: lấy lại đúng file đã kiểm, sao lưu hiện trạng, đẩy artifact, rồi mới nạp', () => {
    const at = ['fetch-backup.sh', 'backup-db.sh', 'actions/upload-artifact', 'restore-db.sh'].map((s) => jobs.restore.indexOf(s));
    expect(at.every((i) => i > 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(jobs.restore).toContain('EXPECTED_SHA256: ${{ needs.check.outputs.sha256 }}');
    expect(jobs.restore).toContain('COUNTS: ${{ needs.check.outputs.counts }}');
    expect(jobs.restore).toMatch(/EXPECTED_COUNTS_FILE/);
  });
  it('bản sao lưu hiện trạng dùng mật khẩu gpg hiện hành, không dùng mật khẩu cũ', () => {
    const step = jobs.restore.split(/^ {6}- /m).find((s) => s.includes('scripts/backup-db.sh')) ?? '';
    expect(step).toMatch(/^ {10}BACKUP_GPG_PASSPHRASE: \$\{\{ secrets\.BACKUP_GPG_PASSPHRASE \}\}$/m);
    expect(step).toMatch(/^ {10}DATABASE_URL: \$\{\{ secrets\.PROD_BACKUP_DATABASE_URL \}\}$/m);
    expect(step).toMatch(/^ {10}OUT_DIR: backup$/m);
  });
  it('chỉ đẩy file đã mã hóa, giữ 30 ngày, ghim action cùng SHA với backup.yml', () => {
    const uses = backup.match(/actions\/upload-artifact@[0-9a-f]{40} # v\S+/)?.[0];
    expect(uses).toBeTruthy();
    expect(wf.match(/actions\/upload-artifact@.*/g)).toEqual([uses]);
    expect(wf.match(/^ {10}path: .*$/gm)).toEqual(['          path: backup/*.gpg']);
    expect(wf).toMatch(/^ {10}retention-days: 30$/m);
    expect(wf).toMatch(/^ {10}if-no-files-found: error$/m);
  });
  it('mọi action ghim theo SHA (workflow này giữ khóa ghi production)', () => {
    const uses = wf.match(/uses: .*/g) ?? [];
    expect(uses).toHaveLength(3);
    for (const u of uses) expect(u).toMatch(/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
  });
  it('thiếu số dòng của job kiểm tra thì dừng trước khi nạp', () => {
    const run = runs.find((r) => r.includes('scripts/restore-db.sh')) ?? '';
    expect(run).toContain(': "${COUNTS:?');
    expect(run.indexOf('COUNTS:?')).toBeLessThan(run.indexOf('scripts/restore-db.sh'));
  });
  it('tắt trigger chỉ trong transaction nạp: pooler có thể dùng lại phiên', () => {
    expect(read('../scripts/restore-db.sh')).toContain('set local session_replication_role = replica;');
  });
  it('cài công cụ Postgres 17 y như backup.yml', () => {
    const cai = /^ {6}# pg_dump phải[^\n]*\n {6}- name: Cài postgresql-client-17\n {8}run: \|\n(?: {10}.*\n)+/m;
    const goc = backup.match(cai)?.[0].split('\n').slice(1).join('\n') ?? '';
    expect(goc).toContain('postgresql-client-17');
    for (const j of Object.values(jobs)) expect(j).toContain(goc);
  });
});
