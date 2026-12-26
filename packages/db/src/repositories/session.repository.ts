import type { Sql } from '../client';
import type { UserRow } from './user.repository';

export interface SessionWithUser {
  sessionId: string;
  expiresAt: string;
  createdAt: string;
  remember: boolean;
  user: UserRow;
}

/** Bảng user_session: dữ liệu tạm, không xóa mềm, xóa hẳn dòng. */
export class SessionRepository {
  constructor(private readonly sql: Sql) {}

  async create(userId: string, tokenHash: string, expiresAt: Date, remember: boolean): Promise<void> {
    await this.sql`
      insert into user_session (user_id, token_hash, expires_at, remember)
      values (${userId}, ${tokenHash}, ${expiresAt}, ${remember})`;
  }

  async findActiveWithUser(tokenHash: string): Promise<SessionWithUser | null> {
    const [row] = await this.sql<({ session_id: string; session_expires_at: string; session_created_at: string; remember: boolean } & UserRow)[]>`
      select s.id as session_id, s.expires_at as session_expires_at, s.created_at as session_created_at, s.remember,
        u.id, u.email, u.full_name, u.role, u.team_id, u.status, u.failed_login_count, u.login_blocked_until,
        u.avatar_key, u.employee_code, u.must_change_password, u.created_at, u.updated_at, u.deleted_at, u.deleted_by
      from user_session s
      join app_user u on u.id = s.user_id
      where s.token_hash = ${tokenHash} and s.expires_at > now() and u.deleted_at is null`;
    if (!row) return null;
    const { session_id, session_expires_at, session_created_at, remember, ...user } = row;
    return { sessionId: session_id, expiresAt: session_expires_at, createdAt: session_created_at, remember, user };
  }

  async extend(sessionId: string, expiresAt: Date): Promise<void> {
    await this.sql`update user_session set expires_at = ${expiresAt} where id = ${sessionId}`;
  }

  async deleteByTokenHash(tokenHash: string): Promise<void> {
    await this.sql`delete from user_session where token_hash = ${tokenHash}`;
  }

  async deleteByUser(userId: string): Promise<void> {
    await this.sql`delete from user_session where user_id = ${userId}`;
  }

  /** Đăng xuất mọi thiết bị khác, giữ phiên đang dùng. */
  async deleteOthersByUser(userId: string, keepTokenHash: string): Promise<void> {
    await this.sql`delete from user_session where user_id = ${userId} and token_hash <> ${keepTokenHash}`;
  }

  async deleteExpiredByUser(userId: string): Promise<void> {
    await this.sql`delete from user_session where user_id = ${userId} and expires_at <= now()`;
  }
}
