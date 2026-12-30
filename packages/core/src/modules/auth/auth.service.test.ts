import type { AuditEntry } from '@ts24-htkh/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthError, NotFoundError, PasswordChangeRequiredError, ValidationError } from '../../errors';
import type { Repos, SessionStore, UnitOfWork, UserStore } from '../../unit-of-work';
import { AuthService } from './auth.service';
import { DUMMY_HASH, type PasswordHasher } from './password-hasher';
import { hashToken } from './session-token';

const SECRET = 's'.repeat(32);
const NOW = new Date('2026-11-18T03:00:00.000Z');
const IDLE_MS = 21600_000;
const DAY = 86400_000;
const CORRECT = 'matkhau-dung';

const MSG_WRONG = 'Email hoặc mật khẩu không đúng';
const MSG_BLOCKED = 'Nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút';
const MSG_LOCKED = 'Tài khoản đã bị khóa, liên hệ Quản lý hoặc Trưởng phòng';
const MSG_TEMP_EXPIRED = 'Mật khẩu tạm đã hết hạn. Nhờ Quản lý hoặc Trưởng phòng đặt lại.';
const MSG_EXPIRED = 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại';

interface FakeUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  team_id: string | null;
  status: string;
  password_hash: string | null;
  failed_login_count: number;
  login_blocked_until: string | null;
  must_change_password: boolean;
  password_set_at: string | null;
}

interface FakeSession {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  remember: boolean;
}

/** Hasher giả: hash = 'h:' + mật khẩu; ghi lại mọi lần verify. */
class FakeHasher implements PasswordHasher {
  verifyCalls: string[] = [];
  async hash(password: string) {
    return `h:${password}`;
  }
  async verify(password: string, phc: string) {
    this.verifyCalls.push(phc);
    return phc === `h:${password}`;
  }
}

class Fake {
  users: FakeUser[] = [];
  sessions: FakeSession[] = [];
  calls: string[] = [];
  audits: (AuditEntry & { tx: number })[] = [];
  transactions = 0;
  now = NOW;

  // Chỉ cài các hàm AuthService dùng.
  readonly userStore = {
    findCredentialsByEmail: async (email) => {
      const u = this.users.find((x) => x.email === email.trim().toLowerCase());
      return u
        ? {
            id: u.id,
            passwordHash: u.password_hash,
            status: u.status,
            failedLoginCount: u.failed_login_count,
            loginBlockedUntil: u.login_blocked_until,
            mustChangePassword: u.must_change_password,
            passwordSetAt: u.password_set_at,
          }
        : null;
    },
    findByEmail: async (email) => {
      const u = this.users.find((x) => x.email === email.trim().toLowerCase());
      return u ? this.row(u) : null;
    },
    findByIdForUpdate: async (id) => {
      this.calls.push(`lock:${id}:${this.transactions}`);
      const u = this.users.find((x) => x.id === id);
      return u ? this.row(u) : null;
    },
    recordFailedLogin: async (id, threshold, blockSeconds) => {
      this.calls.push(`recordFailedLogin:${id}`);
      const u = this.users.find((x) => x.id === id)!;
      if (u.login_blocked_until && Date.parse(u.login_blocked_until) <= this.now.getTime()) {
        u.failed_login_count = 0;
        u.login_blocked_until = null;
      }
      u.failed_login_count += 1;
      if (u.failed_login_count >= threshold) {
        u.login_blocked_until = new Date(this.now.getTime() + blockSeconds * 1000).toISOString();
      }
      return { failedLoginCount: u.failed_login_count, loginBlockedUntil: u.login_blocked_until };
    },
    clearFailedLoginsUnlessBlocked: async (id, verifiedHash) => {
      this.calls.push(`clearFailedLoginsUnlessBlocked:${id}`);
      const u = this.users.find((x) => x.id === id)!;
      if (u.password_hash !== verifiedHash) return false;
      if (u.login_blocked_until && Date.parse(u.login_blocked_until) > this.now.getTime()) return false;
      u.failed_login_count = 0;
      u.login_blocked_until = null;
      return true;
    },
    setPasswordHash: async (id, hash, mustChange) => {
      this.calls.push(`setPasswordHash:${id}:${this.transactions}`);
      const u = this.users.find((x) => x.id === id)!;
      u.password_hash = hash;
      u.must_change_password = mustChange;
      u.password_set_at = mustChange ? this.now.toISOString() : null;
    },
  } as UserStore;

  readonly sessionStore: SessionStore = {
    create: async (userId, tokenHash, expiresAt, remember) => {
      this.sessions.push({ id: `s${this.sessions.length + 1}`, userId, tokenHash, expiresAt, createdAt: this.now, remember });
    },
    findActiveWithUser: async (tokenHash) => {
      const s = this.sessions.find((x) => x.tokenHash === tokenHash && x.expiresAt > this.now);
      const u = s && this.users.find((x) => x.id === s.userId);
      return s && u ? { sessionId: s.id, expiresAt: s.expiresAt.toISOString(), createdAt: s.createdAt.toISOString(), remember: s.remember, user: this.row(u) } : null;
    },
    extend: async (sessionId, expiresAt) => {
      this.calls.push(`extend:${sessionId}:${expiresAt.toISOString()}`);
      this.sessions.find((x) => x.id === sessionId)!.expiresAt = expiresAt;
    },
    deleteByTokenHash: async (tokenHash) => {
      this.calls.push(`deleteByTokenHash:${tokenHash}`);
      this.sessions = this.sessions.filter((x) => x.tokenHash !== tokenHash);
    },
    deleteByUser: async (userId) => {
      this.calls.push(`deleteByUser:${userId}:${this.transactions}`);
      this.sessions = this.sessions.filter((x) => x.userId !== userId);
    },
    deleteOthersByUser: async (userId, keepTokenHash) => {
      this.calls.push(`deleteOthersByUser:${userId}:${keepTokenHash}:${this.transactions}`);
      this.sessions = this.sessions.filter((x) => x.userId !== userId || x.tokenHash === keepTokenHash);
    },
    deleteExpiredByUser: async (userId) => {
      this.calls.push(`deleteExpiredByUser:${userId}`);
    },
  };

  readonly uow: UnitOfWork = {
    transaction: async (fn) => {
      this.transactions += 1;
      const before = structuredClone(this.users);
      const work = fn({
        users: this.userStore,
        sessions: this.sessionStore,
        ts24Sessions: {
          deleteByUser: async (id) => {
            this.calls.push(`ts24.deleteByUser:${id}:${this.transactions}`);
          },
        } as Repos['ts24Sessions'],
        audit: {
          record: async (entry) => {
            this.audits.push({ ...entry, tx: this.transactions });
          },
        },
      } as Partial<Repos> as Repos);
      // Ném lỗi thì hoàn lại hàng user như DB thật; gán vào chính object cũ vì test giữ tham chiếu.
      return work.catch((error: unknown) => {
        this.users.forEach((u, i) => Object.assign(u, before[i]));
        throw error;
      });
    },
  };

  private row(u: FakeUser) {
    return {
      id: u.id,
      email: u.email,
      full_name: u.full_name,
      role: u.role,
      team_id: u.team_id,
      status: u.status,
      failed_login_count: u.failed_login_count,
      login_blocked_until: u.login_blocked_until,
      avatar_key: null,
      employee_code: null,
      must_change_password: u.must_change_password,
      created_at: NOW.toISOString(),
      updated_at: NOW.toISOString(),
      deleted_at: null,
      deleted_by: null,
    };
  }
}

let fake: Fake;
let hasher: FakeHasher;
let service: AuthService;

beforeEach(() => {
  fake = new Fake();
  fake.users.push({
    id: 'u1',
    email: 'quan.ly.1@example.com',
    full_name: 'Trần Thị Quản Lý Một',
    role: 'manager',
    team_id: 't1',
    status: 'active',
    password_hash: `h:${CORRECT}`,
    failed_login_count: 0,
    login_blocked_until: null,
    must_change_password: false,
    password_set_at: null,
  });
  hasher = new FakeHasher();
  service = new AuthService({
    users: fake.userStore,
    sessions: fake.sessionStore,
    uow: fake.uow,
    hasher,
    sessionSecret: SECRET,
    now: () => fake.now,
  });
});

const user = () => fake.users[0]!;
/** Mật khẩu do người khác đặt cách NOW `ms`. */
const setByOther = (ms: number) => {
  user().must_change_password = true;
  user().password_set_at = new Date(NOW.getTime() - ms).toISOString();
};

describe('login', () => {
  it('đúng mật khẩu: lưu hash token, hạn now + 6h, trả CurrentUser', async () => {
    const { token, user: current } = await service.login(' Quan.Ly.1@Example.com ', CORRECT);
    expect(fake.sessions).toHaveLength(1);
    expect(fake.sessions[0]!.tokenHash).toBe(hashToken(token, SECRET));
    expect(fake.sessions[0]!.tokenHash).not.toBe(token);
    expect(fake.sessions[0]!.expiresAt.getTime()).toBe(NOW.getTime() + IDLE_MS);
    expect(current).toEqual({
      id: 'u1',
      email: 'quan.ly.1@example.com',
      fullName: 'Trần Thị Quản Lý Một',
      role: 'manager',
      teamId: 't1',
      avatarKey: null,
    });
    expect(fake.calls).toContain('deleteExpiredByUser:u1');
  });

  it('email không có: verify với DUMMY_HASH, câu chung', async () => {
    await expect(service.login('khong@example.com', 'x')).rejects.toThrow(new AuthError(MSG_WRONG));
    expect(hasher.verifyCalls).toEqual([DUMMY_HASH]);
  });

  it('sai 1–9 lần câu chung, lần 10 câu chặn', async () => {
    for (let i = 1; i <= 9; i++) {
      await expect(service.login(user().email, 'sai')).rejects.toThrow(MSG_WRONG);
    }
    await expect(service.login(user().email, 'sai')).rejects.toThrow(MSG_BLOCKED);
  });

  it('đang chặn thì nhập đúng vẫn bị chặn, không verify', async () => {
    user().failed_login_count = 10;
    user().login_blocked_until = new Date(NOW.getTime() + 60_000).toISOString();
    await expect(service.login(user().email, CORRECT)).rejects.toThrow(MSG_BLOCKED);
    expect(hasher.verifyCalls).toEqual([]);
  });

  it('qua 15 phút nhập đúng thì vào được, đếm sai được reset', async () => {
    user().failed_login_count = 10;
    user().login_blocked_until = new Date(NOW.getTime() + 900_000).toISOString();
    fake.now = new Date(NOW.getTime() + 900_001);
    await expect(service.login(user().email, CORRECT)).resolves.toHaveProperty('token');
    expect(fake.calls).toContain('clearFailedLoginsUnlessBlocked:u1');
  });

  it('bị chặn trong lúc verify (lần sai song song thứ 10) → đúng mật khẩu vẫn bị chặn, không tạo phiên', async () => {
    user().failed_login_count = 9;
    hasher.verify = async (password, phc) => {
      user().failed_login_count = 10;
      user().login_blocked_until = new Date(NOW.getTime() + 900_000).toISOString();
      return phc === `h:${password}`;
    };
    await expect(service.login(user().email, CORRECT)).rejects.toThrow(MSG_BLOCKED);
    expect(fake.sessions).toHaveLength(0);
  });

  it('mật khẩu bị đặt lại trong lúc verify → câu chung, không tạo phiên', async () => {
    hasher.verify = async () => {
      user().password_hash = 'h:mat-khau-moi';
      return true;
    };
    await expect(service.login('quan.ly.1@example.com', CORRECT)).rejects.toEqual(new AuthError(MSG_WRONG));
    expect(fake.sessions).toEqual([]);
  });

  it('xóa đếm và tạo phiên trong cùng một transaction', async () => {
    await service.login('quan.ly.1@example.com', CORRECT);
    expect(fake.transactions).toBe(1);
    expect(fake.sessions).toHaveLength(1);
  });

  it('lần sai thứ 10: câu chặn theo số đếm, không phụ thuộc đồng hồ app lệch với DB', async () => {
    fake.userStore.recordFailedLogin = async () => ({
      failedLoginCount: 10,
      loginBlockedUntil: new Date(NOW.getTime() - 60_000).toISOString(),
    });
    await expect(service.login(user().email, 'sai')).rejects.toThrow(MSG_BLOCKED);
  });

  it('dòng tài khoản biến mất khi ghi lần sai → câu chung, không lỗi 500', async () => {
    fake.userStore.recordFailedLogin = async () => null;
    await expect(service.login(user().email, 'sai')).rejects.toThrow(new AuthError(MSG_WRONG));
  });

  it('chưa có mật khẩu: câu chung, có tính lần sai', async () => {
    user().password_hash = null;
    await expect(service.login(user().email, CORRECT)).rejects.toThrow(MSG_WRONG);
    expect(fake.calls).toContain('recordFailedLogin:u1');
  });

  it('tài khoản khóa: đúng mật khẩu câu khóa, sai mật khẩu câu chung', async () => {
    user().status = 'locked';
    await expect(service.login(user().email, CORRECT)).rejects.toThrow(MSG_LOCKED);
    await expect(service.login(user().email, 'sai')).rejects.toThrow(MSG_WRONG);
    expect(fake.sessions).toHaveLength(0);
  });

  it('tài khoản khóa: đúng mật khẩu không xóa số lần nhập sai', async () => {
    Object.assign(user(), { status: 'locked', failed_login_count: 9 });
    await expect(service.login(user().email, CORRECT)).rejects.toThrow(MSG_LOCKED);
    expect(user().failed_login_count).toBe(9);
    await expect(service.login(user().email, 'sai')).rejects.toThrow(MSG_BLOCKED);
  });

  it('tài khoản khóa, vừa bị chặn trong lúc kiểm mật khẩu: báo chặn, không báo khóa', async () => {
    user().status = 'locked';
    hasher.verify = async () => {
      user().login_blocked_until = new Date(NOW.getTime() + 900_000).toISOString();
      return true;
    };
    await expect(service.login(user().email, CORRECT)).rejects.toEqual(new AuthError(MSG_BLOCKED));
    expect(fake.sessions).toHaveLength(0);
  });

  it('mật khẩu đặt hộ còn 1 phút tới hạn 30 ngày → vào được', async () => {
    setByOther(30 * DAY - 60_000);
    await expect(service.login(user().email, CORRECT)).resolves.toHaveProperty('token');
  });

  it('mật khẩu đặt hộ quá 30 ngày → báo hết hạn, không tạo phiên', async () => {
    setByOther(30 * DAY + 60_000);
    await expect(service.login(user().email, CORRECT)).rejects.toEqual(new AuthError(MSG_TEMP_EXPIRED));
    expect(fake.sessions).toHaveLength(0);
  });

  it('mật khẩu đặt hộ quá hạn, nhập sai → câu chung, tính một lần sai', async () => {
    setByOther(31 * DAY);
    await expect(service.login(user().email, 'sai')).rejects.toEqual(new AuthError(MSG_WRONG));
    expect(user().failed_login_count).toBe(1);
  });

  it('tài khoản khóa có mật khẩu đặt hộ quá hạn → báo khóa', async () => {
    setByOther(31 * DAY);
    user().status = 'locked';
    await expect(service.login(user().email, CORRECT)).rejects.toEqual(new AuthError(MSG_LOCKED));
  });

  it('không còn cờ phải đổi → không tính hạn', async () => {
    setByOther(31 * DAY);
    user().must_change_password = false;
    await expect(service.login(user().email, CORRECT)).resolves.toHaveProperty('token');
  });

  it('còn cờ nhưng chưa ghi thời điểm đặt → chưa hết hạn', async () => {
    user().must_change_password = true;
    await expect(service.login(user().email, CORRECT)).resolves.toHaveProperty('token');
  });
});

describe('authenticate', () => {
  it.each([undefined, ''])('token %j → câu hết hạn', async (token) => {
    await expect(service.authenticate(token)).rejects.toThrow(new AuthError(MSG_EXPIRED));
  });

  it('token không có phiên → câu hết hạn', async () => {
    await expect(service.authenticate('khong-co')).rejects.toThrow(MSG_EXPIRED);
  });

  it('trả CurrentUser cho phiên hợp lệ', async () => {
    const { token } = await service.login(user().email, CORRECT);
    await expect(service.authenticate(token)).resolves.toMatchObject({ id: 'u1', role: 'manager' });
  });

  it('user bị khóa khi đang có phiên → xóa phiên, câu khóa', async () => {
    const { token } = await service.login(user().email, CORRECT);
    user().status = 'locked';
    await expect(service.authenticate(token)).rejects.toThrow(MSG_LOCKED);
    expect(fake.calls).toContain(`deleteByTokenHash:${hashToken(token, SECRET)}`);
    expect(fake.sessions).toHaveLength(0);
  });

  it('cờ phải đổi mật khẩu: chặn mọi nơi, chỉ cho qua khi allowPasswordChange', async () => {
    const { token } = await service.login(user().email, CORRECT);
    user().must_change_password = true;
    await expect(service.authenticate(token)).rejects.toThrow(new PasswordChangeRequiredError());
    await expect(service.authenticate(token, { allowPasswordChange: true })).resolves.toMatchObject({ id: 'u1' });
  });

  it('cờ phải đổi mật khẩu: bị chặn thì không gia hạn phiên', async () => {
    const { token } = await service.login(user().email, CORRECT);
    user().must_change_password = true;
    fake.sessions[0]!.expiresAt = new Date(NOW.getTime() + IDLE_MS - 301_000);
    await expect(service.authenticate(token)).rejects.toBeInstanceOf(PasswordChangeRequiredError);
    expect(fake.calls.some((c) => c.startsWith('extend:'))).toBe(false);
  });

  it('tài khoản bị khóa và có cờ: vẫn báo khóa dù allowPasswordChange', async () => {
    const { token } = await service.login(user().email, CORRECT);
    user().must_change_password = true;
    user().status = 'locked';
    await expect(service.authenticate(token, { allowPasswordChange: true })).rejects.toThrow(new AuthError(MSG_LOCKED));
  });

  it('gia hạn dưới 5 phút thì không extend, trên 5 phút thì extend tới now + 6h', async () => {
    const { token } = await service.login(user().email, CORRECT);
    const session = fake.sessions[0]!;

    session.expiresAt = new Date(NOW.getTime() + IDLE_MS - 60_000);
    await service.authenticate(token);
    expect(fake.calls.some((c) => c.startsWith('extend:'))).toBe(false);

    session.expiresAt = new Date(NOW.getTime() + IDLE_MS - 301_000);
    await service.authenticate(token);
    expect(fake.calls).toContain(`extend:${session.id}:${new Date(NOW.getTime() + IDLE_MS).toISOString()}`);
  });

  it('login không cờ: remember false, hạn now + 6h', async () => {
    await service.login(user().email, CORRECT);
    expect(fake.sessions[0]!.remember).toBe(false);
    expect(fake.sessions[0]!.expiresAt.getTime()).toBe(NOW.getTime() + IDLE_MS);
  });

  it('login có ghi nhớ: remember true, hạn now + 7 ngày', async () => {
    await service.login(user().email, CORRECT, true);
    expect(fake.sessions[0]!.remember).toBe(true);
    expect(fake.sessions[0]!.expiresAt.getTime()).toBe(NOW.getTime() + 7 * DAY);
  });

  it('phiên ghi nhớ: quá 5 phút thì gia hạn tới now + 7 ngày', async () => {
    const { token } = await service.login(user().email, CORRECT, true);
    fake.now = new Date(NOW.getTime() + 6 * 60_000);
    await service.authenticate(token);
    expect(fake.calls).toContain(`extend:s1:${new Date(fake.now.getTime() + 7 * DAY).toISOString()}`);
  });

  it('phiên ghi nhớ: gia hạn không vượt created_at + 30 ngày', async () => {
    const { token } = await service.login(user().email, CORRECT, true);
    fake.sessions[0]!.expiresAt = new Date(NOW.getTime() + 26 * DAY);
    fake.now = new Date(NOW.getTime() + 25 * DAY);
    await service.authenticate(token);
    expect(fake.calls).toContain(`extend:s1:${new Date(NOW.getTime() + 30 * DAY).toISOString()}`);
  });

  it('phiên ghi nhớ đã chạm hạn tối đa: không extend', async () => {
    const { token } = await service.login(user().email, CORRECT, true);
    fake.sessions[0]!.expiresAt = new Date(NOW.getTime() + 30 * DAY);
    fake.now = new Date(NOW.getTime() + 29 * DAY);
    await service.authenticate(token);
    expect(fake.calls.some((c) => c.startsWith('extend:'))).toBe(false);
  });
});

describe('logout', () => {
  it('không có token thì không ném', async () => {
    await expect(service.logout(undefined)).resolves.toBeUndefined();
  });

  it('xóa phiên theo hash token', async () => {
    const { token } = await service.login(user().email, CORRECT);
    await service.logout(token);
    expect(fake.calls).toContain(`deleteByTokenHash:${hashToken(token, SECRET)}`);
    expect(fake.sessions).toHaveLength(0);
  });

  it('chỉ xóa phiên của token đó, giữ phiên đăng nhập lại song song', async () => {
    const { token: old } = await service.login(user().email, CORRECT);
    await service.login(user().email, CORRECT);
    await service.logout(old);
    expect(fake.sessions).toHaveLength(1);
  });
});

describe('setPassword', () => {
  it.each([
    ['7 ký tự', '1234567'],
    ['129 ký tự', 'a'.repeat(129)],
  ])('%s → ValidationError', async (_name, password) => {
    await expect(service.setPassword(user().email, password)).rejects.toBeInstanceOf(ValidationError);
  });

  it('email không có → NotFoundError', async () => {
    await expect(service.setPassword('khong@example.com', '12345678')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('ghi hash và cắt mọi phiên trong một transaction', async () => {
    await service.login(user().email, CORRECT);
    await service.setPassword(' Quan.Ly.1@Example.com ', 'mat-khau-moi');
    expect(user().password_hash).toBe('h:mat-khau-moi');
    expect(user().must_change_password).toBe(true);
    expect(fake.calls).toContain('setPasswordHash:u1:2');
    expect(fake.calls).toContain('deleteByUser:u1:2');
    expect(fake.calls).toContain('ts24.deleteByUser:u1:2');
    expect(fake.sessions).toHaveLength(0);
  });
});

describe('changePassword', () => {
  const NEXT = 'mat-khau-moi';
  /** Đăng nhập hai nơi; trả token của phiên đang dùng. */
  async function signIn() {
    const { token, user: actor } = await service.login(user().email, CORRECT);
    await service.login(user().email, CORRECT);
    fake.calls = [];
    fake.transactions = 0;
    hasher.verifyCalls = [];
    return { token, actor };
  }
  const unchanged = () => {
    expect(user().password_hash).toBe(`h:${CORRECT}`);
    expect(fake.sessions).toHaveLength(2);
    expect(fake.audits).toEqual([]);
  };

  it('đúng: hash mới, tắt cờ, giữ phiên đang dùng, một audit, cùng một transaction', async () => {
    const { token, actor } = await signIn();
    user().must_change_password = true;
    await service.changePassword(actor, token, CORRECT, NEXT);
    expect(user()).toMatchObject({ password_hash: `h:${NEXT}`, must_change_password: false });
    expect(fake.transactions).toBe(1);
    expect(fake.calls).toEqual([
      'lock:u1:1',
      'setPasswordHash:u1:1',
      `deleteOthersByUser:u1:${hashToken(token, SECRET)}:1`,
    ]);
    expect(fake.sessions.map((s) => s.tokenHash)).toEqual([hashToken(token, SECRET)]);
    expect(fake.audits).toEqual([
      { actorId: 'u1', action: 'profile.change_password', targetId: 'u1', detail: {}, tx: 1 },
    ]);
  });

  it.each(['1234567', 'a'.repeat(129)])('mật khẩu mới sai độ dài → ValidationError', async (next) => {
    const { token, actor } = await signIn();
    await expect(service.changePassword(actor, token, CORRECT, next)).rejects.toEqual(
      new ValidationError('Mật khẩu phải dài 8 đến 128 ký tự'),
    );
    unchanged();
  });

  it('mật khẩu mới trùng mật khẩu hiện tại → ValidationError', async () => {
    const { token, actor } = await signIn();
    await expect(service.changePassword(actor, token, CORRECT, CORRECT)).rejects.toEqual(
      new ValidationError('Mật khẩu mới phải khác mật khẩu hiện tại'),
    );
    unchanged();
  });

  it('mật khẩu mới trùng mật khẩu nhập ở ô hiện tại: từ chối trước khi kiểm', async () => {
    const { token, actor } = await signIn();
    await expect(service.changePassword(actor, token, 'sai-nhung-trung', 'sai-nhung-trung')).rejects.toEqual(
      new ValidationError('Mật khẩu mới phải khác mật khẩu hiện tại'),
    );
    expect(hasher.verifyCalls).toEqual([]);
    expect(fake.calls).toEqual([]);
    unchanged();
  });

  it('sai mật khẩu hiện tại → ValidationError, tính một lần sai', async () => {
    const { token, actor } = await signIn();
    await expect(service.changePassword(actor, token, 'sai', NEXT)).rejects.toEqual(
      new ValidationError('Mật khẩu hiện tại không đúng'),
    );
    expect(fake.calls).toEqual(['recordFailedLogin:u1']);
    unchanged();
  });

  it('lần sai thứ 10 → câu chặn', async () => {
    const { token, actor } = await signIn();
    user().failed_login_count = 9;
    await expect(service.changePassword(actor, token, 'sai', NEXT)).rejects.toEqual(new ValidationError(MSG_BLOCKED));
    unchanged();
  });

  it('đang bị chặn → câu chặn, không verify', async () => {
    const { token, actor } = await signIn();
    user().login_blocked_until = new Date(NOW.getTime() + 60_000).toISOString();
    await expect(service.changePassword(actor, token, CORRECT, NEXT)).rejects.toEqual(new ValidationError(MSG_BLOCKED));
    expect(hasher.verifyCalls).toEqual([]);
    unchanged();
  });

  it('bị chặn trong lúc verify → câu chặn, không ghi', async () => {
    const { token, actor } = await signIn();
    hasher.verify = async () => {
      user().login_blocked_until = new Date(NOW.getTime() + 900_000).toISOString();
      return true;
    };
    await expect(service.changePassword(actor, token, CORRECT, NEXT)).rejects.toEqual(new ValidationError(MSG_BLOCKED));
    unchanged();
  });

  it('mật khẩu bị đặt lại trong lúc verify → AuthError, không ghi đè', async () => {
    const { token, actor } = await signIn();
    hasher.verify = async () => {
      user().password_hash = 'h:nguoi-khac-dat';
      return true;
    };
    await expect(service.changePassword(actor, token, CORRECT, NEXT)).rejects.toEqual(new AuthError(MSG_EXPIRED));
    expect(user().password_hash).toBe('h:nguoi-khac-dat');
    expect(fake.audits).toEqual([]);
  });

  it('tài khoản bị khóa trong lúc verify → AuthError, không ghi', async () => {
    const { token, actor } = await signIn();
    hasher.verify = async () => {
      user().status = 'locked';
      return true;
    };
    await expect(service.changePassword(actor, token, CORRECT, NEXT)).rejects.toEqual(new AuthError(MSG_LOCKED));
    unchanged();
  });

  it('đăng nhập lúc còn hạn, đổi lúc mật khẩu đặt hộ đã quá 30 ngày → AuthError, không ghi, hết mọi phiên', async () => {
    const { token, actor } = await signIn();
    setByOther(30 * DAY + 60_000);
    // Ném lỗi trong transaction thì việc xóa phiên bị hoàn lại.
    let committed = false;
    const run = fake.uow.transaction.bind(fake.uow);
    fake.uow.transaction = async (fn) => {
      const result = await run(fn);
      committed = true;
      return result;
    };
    await expect(service.changePassword(actor, token, CORRECT, NEXT)).rejects.toEqual(new AuthError(MSG_TEMP_EXPIRED));
    expect(committed).toBe(true);
    expect(user().password_hash).toBe(`h:${CORRECT}`);
    expect(fake.sessions).toEqual([]);
    expect(fake.audits).toEqual([]);
  });
});
