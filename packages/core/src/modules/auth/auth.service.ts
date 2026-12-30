import type { UserCredentials } from '@ts24-htkh/db';
import type { CurrentUser } from '@ts24-htkh/shared';
import { AuthError, NotFoundError, PasswordChangeRequiredError, ValidationError } from '../../errors';
import type { SessionStore, UnitOfWork, UserStore } from '../../unit-of-work';
import { AccountPolicy } from '../accounts/account.policy';
import { toCurrentUser, type LoginResult } from './auth.dto';
import { DUMMY_HASH, type PasswordHasher } from './password-hasher';
import { hashToken, newToken } from './session-token';

export const MAX_LOGIN_FAILS = 10;
export const LOGIN_BLOCK_SECONDS = 900;
export const SESSION_IDLE_SECONDS = 21600;
export const SESSION_REFRESH_AFTER_SECONDS = 300;
// Ghi nhớ đăng nhập (ADR-0014): hết sau 7 ngày không dùng, tối đa 30 ngày từ lúc đăng nhập.
export const REMEMBER_IDLE_SECONDS = 604800;
export const REMEMBER_MAX_SECONDS = 2592000;
// Mật khẩu do người khác đặt mà chủ tài khoản chưa đổi (ADR-0021).
export const TEMP_PASSWORD_DAYS = 30;

const MSG_PASSWORD = 'Mật khẩu phải dài 8 đến 128 ký tự';
const MSG_WRONG = 'Email hoặc mật khẩu không đúng';
const MSG_WRONG_CURRENT = 'Mật khẩu hiện tại không đúng';
const MSG_BLOCKED = 'Nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút';
const MSG_LOCKED = 'Tài khoản đã bị khóa, liên hệ Quản lý hoặc Trưởng phòng';
const MSG_TEMP_EXPIRED = 'Mật khẩu tạm đã hết hạn. Nhờ Quản lý hoặc Trưởng phòng đặt lại.';
const MSG_EXPIRED = 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại';

export interface AuthServiceDeps {
  users: UserStore;
  sessions: SessionStore;
  uow: UnitOfWork;
  hasher: PasswordHasher;
  sessionSecret: string;
  now?: () => Date;
}

export class AuthService {
  private readonly now: () => Date;

  constructor(private readonly deps: AuthServiceDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  async login(email: string, password: string, remember = false): Promise<LoginResult> {
    const { users, hasher, uow } = this.deps;
    const cred = await users.findCredentialsByEmail(email);
    if (!cred) {
      await hasher.verify(password, DUMMY_HASH);
      throw new AuthError(MSG_WRONG);
    }

    const now = this.now();
    if (isBlocked(cred.loginBlockedUntil, now)) throw new AuthError(MSG_BLOCKED);

    const ok = await hasher.verify(password, cred.passwordHash ?? DUMMY_HASH);
    const verifiedHash = cred.passwordHash;
    if (!ok || !verifiedHash) {
      const after = await users.recordFailedLogin(cred.id, MAX_LOGIN_FAILS, LOGIN_BLOCK_SECONDS);
      // Theo số đếm (DB đặt chặn khi đếm >= ngưỡng), không so đồng hồ app với now() của DB.
      throw new AuthError(after && after.failedLoginCount >= MAX_LOGIN_FAILS ? MSG_BLOCKED : MSG_WRONG);
    }

    const row = await users.findByEmail(email);
    if (!row) throw new AuthError(MSG_WRONG);
    const token = newToken();
    await uow.transaction(async (tx) => {
      // Kiểm chặn và mật khẩu lần nữa, nguyên tử với việc xóa đếm: cả hai có thể vừa đổi trong lúc verify.
      // Câu này khóa hàng tới hết transaction: lần đặt lại mật khẩu song song chạy sau và xóa cả phiên vừa tạo.
      if (!(await tx.users.clearFailedLoginsUnlessBlocked(cred.id, verifiedHash))) {
        const current = await tx.users.findCredentialsByEmail(email);
        throw new AuthError(current?.passwordHash === verifiedHash ? MSG_BLOCKED : MSG_WRONG);
      }
      // Kiểm khóa sau mật khẩu và sau chặn: đoán sai không lộ tài khoản bị khóa. Ném lỗi thì số lần sai được hoàn lại.
      if (cred.status === 'locked') throw new AuthError(MSG_LOCKED);
      if (tempPasswordExpired(cred, now)) throw new AuthError(MSG_TEMP_EXPIRED);
      await tx.sessions.deleteExpiredByUser(cred.id);
      // Lúc tạo, hạn tối đa tính từ đồng hồ app; về sau tính từ created_at của DB. Hai đồng hồ lệch vài giây: chấp nhận.
      await tx.sessions.create(cred.id, hashToken(token, this.deps.sessionSecret), expiryFrom(now, remember, now), remember);
    });
    return { token, user: toCurrentUser(row) };
  }

  /** Chốt duy nhất của cờ phải đổi mật khẩu; chỉ route đổi mật khẩu truyền `allowPasswordChange`. */
  async authenticate(
    token: string | undefined,
    { allowPasswordChange = false }: { allowPasswordChange?: boolean } = {},
  ): Promise<CurrentUser> {
    if (!token) throw new AuthError(MSG_EXPIRED);
    const { sessions } = this.deps;
    const tokenHash = hashToken(token, this.deps.sessionSecret);
    const found = await sessions.findActiveWithUser(tokenHash);
    if (!found) throw new AuthError(MSG_EXPIRED);

    if (found.user.status === 'locked') {
      await sessions.deleteByTokenHash(tokenHash);
      throw new AuthError(MSG_LOCKED);
    }
    if (found.user.must_change_password && !allowPasswordChange) throw new PasswordChangeRequiredError();

    // Lần gia hạn trước = expires_at - idle; chỉ ghi DB khi đã quá 5 phút và hạn mới xa hơn
    // (phiên ghi nhớ đã chạm hạn tối đa thì thôi ghi).
    const now = this.now();
    const expiresAt = Date.parse(found.expiresAt);
    const lastRefresh = expiresAt - idleSeconds(found.remember) * 1000;
    const next = expiryFrom(now, found.remember, new Date(found.createdAt));
    if (now.getTime() - lastRefresh > SESSION_REFRESH_AFTER_SECONDS * 1000 && next.getTime() > expiresAt) {
      await sessions.extend(found.sessionId, next);
    }
    return toCurrentUser(found.user);
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.deps.sessions.deleteByTokenHash(hashToken(token, this.deps.sessionSecret));
  }

  /**
   * Tự đổi mật khẩu; các phiên khác của mình bị đăng xuất. Nhập sai mật khẩu hiện tại đếm chung với đăng nhập sai,
   * báo 400 chứ không 401 (401 làm giao diện đăng xuất).
   */
  async changePassword(actor: CurrentUser, token: string, current: string, next: string): Promise<void> {
    AccountPolicy.assert(actor, 'profile.change_password', actor);
    assertPassword(next);
    if (next === current) throw new ValidationError('Mật khẩu mới phải khác mật khẩu hiện tại');
    const { users, hasher, uow } = this.deps;
    const cred = await users.findCredentialsByEmail(actor.email);
    const verifiedHash = cred?.passwordHash;
    if (!cred || !verifiedHash) throw new AuthError(MSG_EXPIRED);
    if (isBlocked(cred.loginBlockedUntil, this.now())) throw new ValidationError(MSG_BLOCKED);

    if (!(await hasher.verify(current, verifiedHash))) {
      const after = await users.recordFailedLogin(cred.id, MAX_LOGIN_FAILS, LOGIN_BLOCK_SECONDS);
      throw new ValidationError(after && after.failedLoginCount >= MAX_LOGIN_FAILS ? MSG_BLOCKED : MSG_WRONG_CURRENT);
    }
    const hash = await hasher.hash(next);
    const expired = await uow.transaction(async (tx) => {
      // Khóa hàng rồi kiểm lại: khóa, chặn hoặc mật khẩu mới có thể vừa được đặt trong lúc verify và băm.
      const row = await tx.users.findByIdForUpdate(actor.id);
      const latest = await tx.users.findCredentialsByEmail(actor.email);
      if (!row || latest?.passwordHash !== verifiedHash) throw new AuthError(MSG_EXPIRED);
      if (row.status === 'locked') throw new AuthError(MSG_LOCKED);
      if (isBlocked(row.login_blocked_until, this.now())) throw new ValidationError(MSG_BLOCKED);
      if (tempPasswordExpired(latest, this.now())) {
        // Cắt phiên để giao diện về trang đăng nhập; ném lỗi ở đây thì việc xóa bị hoàn lại.
        await tx.sessions.deleteByUser(actor.id);
        return true;
      }
      await tx.users.setPasswordHash(actor.id, hash, false);
      await tx.sessions.deleteOthersByUser(actor.id, hashToken(token, this.deps.sessionSecret));
      await tx.audit.record({ actorId: actor.id, action: 'profile.change_password', targetId: actor.id, detail: {} });
      return false;
    });
    if (expired) throw new AuthError(MSG_TEMP_EXPIRED);
  }

  /** Đặt hộ từ dòng lệnh: chủ tài khoản phải đổi ở lần đăng nhập đầu. */
  async setPassword(email: string, password: string): Promise<void> {
    assertPassword(password);
    const user = await this.deps.users.findByEmail(email);
    if (!user) throw new NotFoundError('Không tìm thấy tài khoản với email này');
    const hash = await this.deps.hasher.hash(password);
    await this.deps.uow.transaction(async ({ users, sessions, ts24Sessions }) => {
      await users.setPasswordHash(user.id, hash, true);
      await sessions.deleteByUser(user.id);
      await ts24Sessions.deleteByUser(user.id);
    });
  }
}

function assertPassword(password: string): void {
  if (password.length < 8 || password.length > 128) throw new ValidationError(MSG_PASSWORD);
}

function isBlocked(until: string | null, now: Date): boolean {
  return until !== null && Date.parse(until) > now.getTime();
}

/** Chưa ghi nhận thời điểm đặt thì coi như còn hạn: bản web cũ có thể vừa đặt mật khẩu mà không ghi cột này. */
function tempPasswordExpired(cred: UserCredentials, now: Date): boolean {
  if (!cred.mustChangePassword || cred.passwordSetAt === null) return false;
  return now.getTime() - Date.parse(cred.passwordSetAt) > TEMP_PASSWORD_DAYS * 86400_000;
}

function idleSeconds(remember: boolean): number {
  return remember ? REMEMBER_IDLE_SECONDS : SESSION_IDLE_SECONDS;
}

function expiryFrom(now: Date, remember: boolean, createdAt: Date): Date {
  const idle = now.getTime() + idleSeconds(remember) * 1000;
  return new Date(remember ? Math.min(idle, createdAt.getTime() + REMEMBER_MAX_SECONDS * 1000) : idle);
}
