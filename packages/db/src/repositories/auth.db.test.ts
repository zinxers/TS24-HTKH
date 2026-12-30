import { afterAll, describe, expect, it } from 'vitest';
import type { Sql } from '../client';
import { appSql, inRollback } from '../test/db';
import { SessionRepository } from './session.repository';
import { UserRepository } from './user.repository';

afterAll(async () => {
  await appSql().end();
});

async function idOf(tx: Sql, email: string): Promise<string> {
  const [row] = await tx<{ id: string }[]>`select id from app_user where email = ${email}`;
  return row!.id;
}

async function hashOf(users: UserRepository, email: string): Promise<string> {
  return (await users.findCredentialsByEmail(email))!.passwordHash!;
}

const inSeconds = (iso: string | null) => (Date.parse(iso!) - Date.now()) / 1000;

describe('UserRepository: đăng nhập', () => {
  it('findCredentialsByEmail chuẩn hóa email, trả hash', async () => {
    await inRollback(appSql(), async (tx) => {
      const cred = await new UserRepository(tx).findCredentialsByEmail(' Quan.Ly.1@Example.com ');
      expect(cred?.passwordHash?.startsWith('$argon2id$')).toBe(true);
      expect(cred).toMatchObject({ status: 'active', failedLoginCount: 0, loginBlockedUntil: null });
    });
  });

  it('findCredentialsByEmail bỏ dòng đã xóa mềm', async () => {
    await inRollback(appSql(), async (tx) => {
      await tx`update app_user set deleted_at = now() where email = 'nhan.vien.1a@example.com'`;
      expect(await new UserRepository(tx).findCredentialsByEmail('nhan.vien.1a@example.com')).toBeNull();
    });
  });

  it('findById, findByEmail không trả password_hash', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const byEmail = await users.findByEmail('quan.ly.1@example.com');
      expect(byEmail).not.toBeNull();
      expect(byEmail).not.toHaveProperty('password_hash');
      const byId = await users.findById(byEmail!.id);
      expect(byId?.email).toBe('quan.ly.1@example.com');
      expect(byId).not.toHaveProperty('password_hash');
      expect(byId).toHaveProperty('login_blocked_until', null);
    });
  });

  it('recordFailedLogin chặn ở lần thứ 10', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const id = await idOf(tx, 'nhan.vien.1b@example.com');
      for (let i = 1; i <= 9; i++) {
        expect(await users.recordFailedLogin(id, 10, 900)).toEqual({ failedLoginCount: i, loginBlockedUntil: null });
      }
      const tenth = await users.recordFailedLogin(id, 10, 900);
      expect(tenth?.failedLoginCount).toBe(10);
      expect(Math.abs(inSeconds(tenth?.loginBlockedUntil ?? null) - 900)).toBeLessThan(5);
    });
  });

  it('recordFailedLogin sau khi hết chặn: đếm lại từ 1, bỏ mốc chặn cũ', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const id = await idOf(tx, 'nhan.vien.1b@example.com');
      await tx`update app_user set failed_login_count = 10, login_blocked_until = now() - interval '1 second' where id = ${id}`;
      expect(await users.recordFailedLogin(id, 10, 900)).toEqual({ failedLoginCount: 1, loginBlockedUntil: null });
      expect(await users.recordFailedLogin(id, 10, 900)).toEqual({ failedLoginCount: 2, loginBlockedUntil: null });
    });
  });

  it('recordFailedLogin với id không có → null', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      expect(await users.recordFailedLogin('00000000-0000-0000-0000-000000000000', 10, 900)).toBeNull();
    });
  });

  it('hai lần sai song song tăng đủ 2', async () => {
    const sql = appSql();
    const users = new UserRepository(sql);
    const id = await idOf(sql, 'nhan.vien.3b@example.com');
    const clean = () => sql`update app_user set failed_login_count = 0, login_blocked_until = null where id = ${id}`;
    try {
      await clean();
      await Promise.all([users.recordFailedLogin(id, 10, 900), users.recordFailedLogin(id, 10, 900)]);
      expect((await users.findCredentialsByEmail('nhan.vien.3b@example.com'))?.failedLoginCount).toBe(2);
    } finally {
      await clean();
    }
  });

  it('clearFailedLoginsUnlessBlocked: chưa chặn hoặc hết chặn → về 0, trả true', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const id = await idOf(tx, 'nhan.vien.2a@example.com');
      await tx`update app_user set failed_login_count = 10, login_blocked_until = now() - interval '1 second' where id = ${id}`;
      expect(await users.clearFailedLoginsUnlessBlocked(id, await hashOf(users, 'nhan.vien.2a@example.com'))).toBe(true);
      expect(await users.findCredentialsByEmail('nhan.vien.2a@example.com')).toMatchObject({
        failedLoginCount: 0,
        loginBlockedUntil: null,
      });
    });
  });

  it('clearFailedLoginsUnlessBlocked: đang chặn → giữ nguyên, trả false', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const id = await idOf(tx, 'nhan.vien.2a@example.com');
      await tx`update app_user set failed_login_count = 10, login_blocked_until = now() + interval '1 hour' where id = ${id}`;
      expect(await users.clearFailedLoginsUnlessBlocked(id, await hashOf(users, 'nhan.vien.2a@example.com'))).toBe(false);
      expect((await users.findCredentialsByEmail('nhan.vien.2a@example.com'))?.failedLoginCount).toBe(10);
    });
  });

  it('clearFailedLoginsUnlessBlocked: hash đã đổi → không đổi gì, trả false', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const id = await idOf(tx, 'nhan.vien.2a@example.com');
      await tx`update app_user set failed_login_count = 3 where id = ${id}`;
      expect(await users.clearFailedLoginsUnlessBlocked(id, '$argon2id$cu')).toBe(false);
      expect((await users.findCredentialsByEmail('nhan.vien.2a@example.com'))?.failedLoginCount).toBe(3);
    });
  });

  it('setPasswordHash ghi hash mới, reset đếm và chặn', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const id = await idOf(tx, 'nhan.vien.2b@example.com');
      await tx`update app_user set failed_login_count = 10, login_blocked_until = now() + interval '1 hour' where id = ${id}`;
      await users.setPasswordHash(id, '$argon2id$moi', false);
      expect(await users.findCredentialsByEmail('nhan.vien.2b@example.com')).toMatchObject({
        passwordHash: '$argon2id$moi',
        failedLoginCount: 0,
        loginBlockedUntil: null,
      });
    });
  });
});

describe('UserRepository: cờ phải đổi mật khẩu', () => {
  it('tài khoản đang có: cờ false', async () => {
    await inRollback(appSql(), async (tx) => {
      const rows = await tx<{ n: number }[]>`select count(*)::int as n from app_user where must_change_password`;
      expect(rows[0]!.n).toBe(0);
      expect(await new UserRepository(tx).findByEmail('quan.ly.1@example.com')).toHaveProperty(
        'must_change_password',
        false,
      );
    });
  });

  it('setPasswordHash bật rồi tắt cờ theo tham số', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const id = await idOf(tx, 'nhan.vien.2b@example.com');
      await users.setPasswordHash(id, '$argon2id$moi', true);
      expect((await users.findById(id))?.must_change_password).toBe(true);
      await users.setPasswordHash(id, '$argon2id$moi-2', false);
      expect((await users.findById(id))?.must_change_password).toBe(false);
    });
  });

  it('setPasswordHash: đặt hộ ghi thời điểm, đặt lại tính từ đầu, tự đổi thì xóa', async () => {
    await inRollback(appSql(), async (tx) => {
      const email = 'nhan.vien.2b@example.com';
      const users = new UserRepository(tx);
      const id = await idOf(tx, email);
      const cred = async () => (await users.findCredentialsByEmail(email))!;
      expect(await cred()).toMatchObject({ mustChangePassword: false, passwordSetAt: null });
      await users.setPasswordHash(id, '$argon2id$moi', true);
      expect((await cred()).mustChangePassword).toBe(true);
      expect(Math.abs(inSeconds((await cred()).passwordSetAt))).toBeLessThan(5);
      await tx`update app_user set password_set_at = now() - interval '40 days' where id = ${id}`;
      await users.setPasswordHash(id, '$argon2id$moi-2', true);
      expect(Math.abs(inSeconds((await cred()).passwordSetAt))).toBeLessThan(5);
      await users.setPasswordHash(id, '$argon2id$moi-3', false);
      expect(await cred()).toMatchObject({ mustChangePassword: false, passwordSetAt: null });
    });
  });
});

describe('SessionRepository', () => {
  const future = () => new Date(Date.now() + 3600_000);

  it('create rồi findActiveWithUser trả user không có password_hash', async () => {
    await inRollback(appSql(), async (tx) => {
      const id = await idOf(tx, 'quan.ly.2@example.com');
      const sessions = new SessionRepository(tx);
      await sessions.create(id, 'hash-1', future(), false);
      const found = await sessions.findActiveWithUser('hash-1');
      expect(found?.user.email).toBe('quan.ly.2@example.com');
      expect(found?.user).not.toHaveProperty('password_hash');
      expect(Math.abs(inSeconds(found!.expiresAt) - 3600)).toBeLessThan(5);
      expect(await sessions.findActiveWithUser('khong-co')).toBeNull();
    });
  });

  it('findActiveWithUser trả avatar_key', async () => {
    await inRollback(appSql(), async (tx) => {
      const id = await idOf(tx, 'quan.ly.2@example.com');
      const key = '11111111-1111-4111-8111-111111111111';
      const sessions = new SessionRepository(tx);
      await sessions.create(id, 'hash-anh', future(), false);
      expect((await sessions.findActiveWithUser('hash-anh'))?.user.avatar_key).toBeNull();
      await tx`update app_user set avatar_key = ${key} where id = ${id}`;
      expect((await sessions.findActiveWithUser('hash-anh'))?.user.avatar_key).toBe(key);
    });
  });

  it('phiên hết hạn hoặc user đã xóa mềm thì null', async () => {
    await inRollback(appSql(), async (tx) => {
      const id = await idOf(tx, 'quan.ly.3@example.com');
      const sessions = new SessionRepository(tx);
      await sessions.create(id, 'het-han', new Date(Date.now() - 1000), false);
      expect(await sessions.findActiveWithUser('het-han')).toBeNull();
      await sessions.create(id, 'con-han', future(), false);
      await tx`update app_user set deleted_at = now() where id = ${id}`;
      expect(await sessions.findActiveWithUser('con-han')).toBeNull();
    });
  });

  it('create lưu remember; findActiveWithUser trả remember, createdAt', async () => {
    await inRollback(appSql(), async (tx) => {
      const id = await idOf(tx, 'quan.ly.2@example.com');
      const sessions = new SessionRepository(tx);
      await sessions.create(id, 'nho-1', future(), true);
      const nho = await sessions.findActiveWithUser('nho-1');
      expect(nho?.remember).toBe(true);
      expect(Math.abs(inSeconds(nho!.createdAt))).toBeLessThan(5);
      await sessions.create(id, 'khong-nho', future(), false);
      expect((await sessions.findActiveWithUser('khong-nho'))?.remember).toBe(false);
    });
  });

  it('dòng insert không có cột remember (bản web cũ) mặc định false', async () => {
    await inRollback(appSql(), async (tx) => {
      const id = await idOf(tx, 'quan.ly.2@example.com');
      await tx`insert into user_session (user_id, token_hash, expires_at) values (${id}, 'web-cu', ${future()})`;
      expect((await new SessionRepository(tx).findActiveWithUser('web-cu'))?.remember).toBe(false);
    });
  });

  it('extend đổi expiresAt', async () => {
    await inRollback(appSql(), async (tx) => {
      const id = await idOf(tx, 'nhan.vien.3a@example.com');
      const sessions = new SessionRepository(tx);
      await sessions.create(id, 'gia-han', future(), false);
      const s = await sessions.findActiveWithUser('gia-han');
      await sessions.extend(s!.sessionId, new Date(Date.now() + 7200_000));
      expect(Math.abs(inSeconds((await sessions.findActiveWithUser('gia-han'))!.expiresAt) - 7200)).toBeLessThan(5);
    });
  });

  it('deleteByTokenHash, deleteByUser, deleteExpiredByUser', async () => {
    await inRollback(appSql(), async (tx) => {
      const id = await idOf(tx, 'nhan.vien.3a@example.com');
      const sessions = new SessionRepository(tx);
      const count = async () =>
        (await tx<{ n: number }[]>`select count(*)::int as n from user_session where user_id = ${id}`)[0]!.n;

      await sessions.create(id, 'a', future(), false);
      await sessions.create(id, 'b', future(), false);
      await sessions.create(id, 'c', new Date(Date.now() - 1000), false);
      await sessions.deleteExpiredByUser(id);
      expect(await count()).toBe(2);
      await sessions.deleteByTokenHash('a');
      expect(await sessions.findActiveWithUser('a')).toBeNull();
      expect(await count()).toBe(1);
      await sessions.deleteByUser(id);
      expect(await count()).toBe(0);
    });
  });

  it('findActiveWithUser trả must_change_password', async () => {
    await inRollback(appSql(), async (tx) => {
      const id = await idOf(tx, 'quan.ly.2@example.com');
      const sessions = new SessionRepository(tx);
      await sessions.create(id, 'hash-co', future(), false);
      expect((await sessions.findActiveWithUser('hash-co'))?.user.must_change_password).toBe(false);
      await new UserRepository(tx).setPasswordHash(id, '$argon2id$moi', true);
      expect((await sessions.findActiveWithUser('hash-co'))?.user.must_change_password).toBe(true);
    });
  });

  it('deleteOthersByUser chỉ xóa phiên khác của cùng người', async () => {
    await inRollback(appSql(), async (tx) => {
      const id = await idOf(tx, 'nhan.vien.3a@example.com');
      const sessions = new SessionRepository(tx);
      await sessions.create(id, 'giu', future(), false);
      await sessions.create(id, 'khac', future(), false);
      await sessions.create(await idOf(tx, 'nhan.vien.3b@example.com'), 'nguoi-khac', future(), false);
      await sessions.deleteOthersByUser(id, 'giu');
      expect(await sessions.findActiveWithUser('giu')).not.toBeNull();
      expect(await sessions.findActiveWithUser('khac')).toBeNull();
      expect(await sessions.findActiveWithUser('nguoi-khac')).not.toBeNull();
    });
  });
});
