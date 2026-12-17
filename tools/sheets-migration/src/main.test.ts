import type { IsoDate } from '@ts24-htkh/shared';
import { describe, expect, it, vi } from 'vitest';
// Test không dựng xlsx thật: readSheets trả thẳng ma trận theo tab.
vi.mock('@ts24-htkh/xlsx-report', async (orig) => ({ ...(await orig<object>()), readSheets: (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)) }));
import { run, type Io } from './main';

const PASS = 'Pw-fixture-123';
const USER_HEAD = ['Email', 'Chức vụ', 'Họ và tên', 'Team', 'Mật khẩu', 'Trạng thái', 'Đăng nhập sai'];
const KPI_HEAD = ['Timestamp', 'ID (mail)', 'Họ và Tên', 'Ticket Number', 'Team', 'Kênh - Tình trạng', 'Phân loại Ticket', 'Nội dung hỗ trợ', 'Row ID'];

const xlsx = (tabs: Record<string, string[][]>) => new TextEncoder().encode(JSON.stringify(tabs));
const GOOD = xlsx({
  USER: [USER_HEAD, ['a@example.com', 'Trưởng phòng', 'An', '', PASS, 'Hoạt động', '']],
  KPI: [KPI_HEAD, ['16/11/2026 10:00:00', 'a@example.com', 'An', 'TICKET/123', '', 'Chat Hoàn Thành', 'Hỗ trợ sử dụng', 'nd', 'abcdefgh-1']],
});
const BAD = xlsx({ USER: [USER_HEAD, ['a@example.com', 'Lạ', 'An', '', '', 'Hoạt động', '']], KPI: [KPI_HEAD] });

function mk(over: Partial<Io> & { bytes?: Uint8Array } = {}) {
  const out: string[] = [];
  const migrate = vi.fn(async () => ({ ok: true, diff: [] as { key: string; sheet: number; db: number }[] }));
  const io: Io = {
    readFile: () => over.bytes ?? GOOD,
    env: () => 'postgresql://postgres:x@127.0.0.1:54322/postgres',
    print: (l) => out.push(l),
    today: () => '2026-12-16' as IsoDate,
    migrate,
    ...over,
  };
  return { io, out, migrate, text: () => out.join('\n') };
}

describe('run', () => {
  it('không tham số thì in cách dùng, trả 1', async () => {
    const m = mk();
    expect(await run([], m.io)).toBe(1);
    expect(m.text()).toContain('Cách dùng: pnpm --filter @ts24-htkh/sheets-migration start <file.xlsx> [--dry-run]');
  });
  it('--dry-run trả 0, không migrate, không in email/mật khẩu', async () => {
    const m = mk({ env: () => { throw new Error('không được đọc env'); } });
    expect(await run(['f.xlsx', '--dry-run'], m.io)).toBe(0);
    expect(m.migrate).not.toHaveBeenCalled();
    expect(m.text()).toContain('Chạy thử: không ghi gì.');
    expect(m.text()).not.toContain('@example.com');
    expect(m.text()).not.toContain(PASS);
  });
  it('không in dòng Tài khoản giữ chỗ', async () => {
    const m = mk();
    await run(['f.xlsx', '--dry-run'], m.io);
    expect(m.text()).not.toContain('giữ chỗ');
  });
  it('có reject thì trả 1, không migrate', async () => {
    const m = mk({ bytes: BAD });
    expect(await run(['f.xlsx'], m.io)).toBe(1);
    expect(m.migrate).not.toHaveBeenCalled();
    expect(m.text()).toContain('Có dòng bị từ chối: không ghi gì.');
    expect(m.text()).not.toContain('@example.com');
  });
  it('host lạ thì từ chối, không migrate', async () => {
    const m = mk({ env: () => 'postgresql://postgres:x@db.example.com:5432/postgres' });
    expect(await run(['f.xlsx'], m.io)).toBe(1);
    expect(m.migrate).not.toHaveBeenCalled();
  });
  it('thiếu MIGRATION_DATABASE_URL thì trả 1', async () => {
    const m = mk({ env: () => undefined });
    expect(await run(['f.xlsx'], m.io)).toBe(1);
    expect(m.migrate).not.toHaveBeenCalled();
  });
  it('ok thì in host và đối chiếu lệch 0', async () => {
    const m = mk();
    expect(await run(['f.xlsx'], m.io)).toBe(0);
    expect(m.text()).toContain('Cơ sở dữ liệu: 127.0.0.1:54322');
    expect(m.text()).toContain('Đối chiếu lệch 0: đã chép xong.');
  });
  it('lệch thì in #n thay email, trả 1', async () => {
    const m = mk({ migrate: async () => ({ ok: false, diff: [{ key: 'a@example.com|M|2026-11-16', sheet: 5000, db: 0 }] }) });
    expect(await run(['f.xlsx'], m.io)).toBe(1);
    expect(m.text()).not.toContain('a@example.com');
    expect(m.text()).toContain('#1|M|2026-11-16');
    expect(m.text()).toContain('Đối chiếu lệch: đã hoàn tác, DB giữ nguyên.');
  });
  it('lỗi PostgresError: chỉ in mã SQLSTATE, không in message (có thể chứa giá trị ô)', async () => {
    const err = Object.assign(new Error('invalid input syntax for type uuid: "secret@example.com"'), { code: '22P02', severity: 'ERROR' });
    const m = mk({ migrate: async () => { throw err; } });
    expect(await run(['f.xlsx'], m.io)).toBe(1);
    expect(m.text()).toContain('22P02');
    expect(m.text()).not.toContain('secret@example.com');
  });
  it('migrate ném lỗi thì chỉ in message, không in detail', async () => {
    const err = Object.assign(new Error('Lỗi ghi DB'), { detail: 'Key (email)=(secret@example.com) already exists.' });
    const m = mk({ migrate: async () => { throw err; } });
    expect(await run(['f.xlsx'], m.io)).toBe(1);
    expect(m.text()).toContain('Lỗi ghi DB');
    expect(m.text()).not.toContain('secret@example.com');
  });
});
