import type { Ts24SessionRow } from '@ts24-htkh/db';
import type { CurrentUser, Ts24Status } from '@ts24-htkh/shared';
import { AuthError, Ts24AuthError, Ts24Error, Ts24LoginError } from '../../errors';
import type { OdooClient } from '../../integrations/ts24/odoo-client';
import { openSessionId, sealSessionId } from '../../integrations/ts24/session-crypto';
import type { Ts24SessionStore, UnitOfWork } from '../../unit-of-work';
import { Ts24Policy } from './ts24.policy';

const MSG_EMAIL = 'Tài khoản TS24 phải trùng email đăng nhập web';
const MSG_EXPIRED = 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại';

export interface Ts24SessionServiceDeps {
  /** Hàm để thiếu env TS24 chỉ làm hỏng route TS24. */
  odoo: () => OdooClient;
  sessions: Ts24SessionStore;
  uow: UnitOfWork;
  sessionKey: () => Buffer;
  now?: () => number;
}

const LOGGED_OUT = { loggedIn: false, odooLogin: null, odooName: null, checkedAt: null } as const;

/** Phiên TS24 (Odoo) của từng người dùng. session_id chỉ ở server, lưu đã mã hóa; không lưu mật khẩu. */
export class Ts24SessionService {
  private readonly now: () => number;

  constructor(private readonly deps: Ts24SessionServiceDeps) {
    this.now = deps.now ?? Date.now;
  }

  async status(actor: CurrentUser): Promise<Ts24Status> {
    Ts24Policy.assert(actor, 'ts24.use');
    const row = await this.deps.sessions.get(actor.id);
    const sid = row && (await this.open(actor, row));
    if (row && sid) {
      const t0 = this.now();
      try {
        const info = await this.deps.odoo().sessionInfo(sid);
        const latencyMs = this.now() - t0;
        await this.deps.sessions.touch(actor.id);
        const checkedAt = new Date(this.now()).toISOString();
        return { reachable: true, latencyMs, loggedIn: true, odooLogin: row.odooLogin, odooName: info.name, checkedAt };
      } catch (e) {
        if (e instanceof Ts24Error) {
          // Không tới được Odoo: chưa biết phiên còn hay mất, giữ nguyên.
          return { reachable: false, latencyMs: null, loggedIn: true, odooLogin: row.odooLogin, odooName: row.odooName, checkedAt: row.checkedAt };
        }
        if (!(e instanceof Ts24AuthError)) throw e;
        await this.deps.sessions.deleteIfMatches(actor.id, row.sessionIdEnc);
      }
    }
    return { ...(await this.probe()), ...LOGGED_OUT };
  }

  async login(actor: CurrentUser, password: string): Promise<Ts24Status> {
    Ts24Policy.assert(actor, 'ts24.use');
    const key = this.deps.sessionKey();
    const t0 = this.now();
    const auth = await this.deps.odoo().authenticate(actor.email, password);
    const latencyMs = this.now() - t0;
    try {
      if (auth.username.toLowerCase() !== actor.email.toLowerCase()) throw new Ts24LoginError(MSG_EMAIL);
      await this.deps.uow.transaction(async ({ users, ts24Sessions }) => {
        const me = await users.findByIdForUpdate(actor.id);
        if (!me || me.status !== 'active' || me.must_change_password) throw new AuthError(MSG_EXPIRED);
        await ts24Sessions.upsert({
          userId: actor.id,
          sessionIdEnc: sealSessionId(key, auth.sessionId),
          odooUid: auth.uid,
          odooLogin: auth.username,
          odooName: auth.name,
        });
      });
    } catch (e) {
      // Phiên Odoo mới không được lưu thì hủy, không để mồ côi (best-effort).
      await this.deps.odoo().destroy(auth.sessionId).catch(() => undefined);
      throw e;
    }
    const checkedAt = new Date(this.now()).toISOString();
    return { reachable: true, latencyMs, loggedIn: true, odooLogin: auth.username, odooName: auth.name, checkedAt };
  }

  async logout(actor: CurrentUser): Promise<void> {
    Ts24Policy.assert(actor, 'ts24.use');
    const row = await this.deps.sessions.get(actor.id);
    const sid = row && (await this.open(actor, row));
    if (sid) {
      try {
        await this.deps.odoo().destroy(sid);
      } catch (e) {
        // Odoo lỗi hay phiên đã mất vẫn xóa phiên phía mình.
        if (!(e instanceof Ts24Error || e instanceof Ts24AuthError)) throw e;
      }
    }
    // Chỉ xóa đúng phiên đã đọc: phiên đăng nhập lại chạy song song (tab khác) được giữ.
    if (row) await this.deps.sessions.deleteIfMatches(actor.id, row.sessionIdEnc);
  }

  /** Chạy fn với session_id; Odoo báo hết phiên thì xóa đúng phiên đã đọc (không xóa phiên đăng nhập lại). */
  async withSession<T>(actor: CurrentUser, fn: (sid: string, row: Ts24SessionRow) => Promise<T>): Promise<T> {
    Ts24Policy.assert(actor, 'ts24.use');
    const row = await this.deps.sessions.get(actor.id);
    const sid = row && (await this.open(actor, row));
    if (!row || !sid) throw new Ts24AuthError();
    try {
      return await fn(sid, row);
    } catch (e) {
      if (e instanceof Ts24AuthError) await this.deps.sessions.deleteIfMatches(actor.id, row.sessionIdEnc);
      throw e;
    }
  }

  /** Giải mã không được (đổi khóa, dòng hỏng) thì coi như hết phiên: xóa, trả null. */
  private async open(actor: CurrentUser, row: Ts24SessionRow): Promise<string | null> {
    const key = this.deps.sessionKey();
    try {
      return openSessionId(key, row.sessionIdEnc);
    } catch {
      await this.deps.sessions.deleteIfMatches(actor.id, row.sessionIdEnc);
      return null;
    }
  }

  private async probe(): Promise<Pick<Ts24Status, 'reachable' | 'latencyMs'>> {
    const t0 = this.now();
    try {
      await this.deps.odoo().versionInfo();
      return { reachable: true, latencyMs: this.now() - t0 };
    } catch (e) {
      if (e instanceof Ts24Error) return { reachable: false, latencyMs: null };
      throw e;
    }
  }
}
