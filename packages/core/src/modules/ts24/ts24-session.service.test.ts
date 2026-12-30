import type { Ts24SessionRow, UserRow } from '@ts24-htkh/db';
import type { CurrentUser } from '@ts24-htkh/shared';
import { randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthError, Ts24AuthError, Ts24Error } from '../../errors';
import type { OdooClient } from '../../integrations/ts24/odoo-client';
import { openSessionId, sealSessionId } from '../../integrations/ts24/session-crypto';
import type { Repos, Ts24SessionStore, UnitOfWork, UserStore } from '../../unit-of-work';
import { Ts24SessionService } from './ts24-session.service';

const KEY = randomBytes(32);
const SID = 'abc123';
const PW = 'secret-pw';
const actor: CurrentUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'Nv@Example.com',
  fullName: 'Nhân viên',
  role: 'staff',
  teamId: 'team-1',
  avatarKey: null,
};

class Fake {
  rows = new Map<string, Ts24SessionRow>();
  userStatus: string | null = 'active';
  mustChangePassword = false;
  calls: string[] = [];
  odooUsername = 'nv@example.com';
  sessionInfoError: Error | undefined;
  versionError: Error | undefined;
  destroyError: Error | undefined;

  sessions: Ts24SessionStore = {
    get: async (id) => this.rows.get(id) ?? null,
    upsert: async (r) => {
      this.rows.set(r.userId, { ...r, checkedAt: '2026-12-07T00:00:00.000Z' });
    },
    touch: async (id) => {
      this.calls.push(`touch:${id}`);
    },
    deleteByUser: async (id) => {
      this.rows.delete(id);
    },
    deleteIfMatches: async (id, enc) => {
      if (this.rows.get(id)?.sessionIdEnc === enc) this.rows.delete(id);
    },
  };

  odoo = {
    authenticate: async (login: string, password: string) => {
      this.calls.push(`auth:${login}:${password === PW}`);
      return { sessionId: SID, uid: 7, name: 'Nhân viên', username: this.odooUsername };
    },
    sessionInfo: async (sid: string) => {
      this.calls.push(`info:${sid}`);
      if (this.sessionInfoError) throw this.sessionInfoError;
      return { uid: 7, name: 'Nhân viên', username: this.odooUsername };
    },
    destroy: async (sid: string) => {
      this.calls.push(`destroy:${sid}`);
      if (this.destroyError) throw this.destroyError;
    },
    versionInfo: async () => {
      this.calls.push('version');
      if (this.versionError) throw this.versionError;
      return { serverVersion: '15.0' };
    },
  } as unknown as OdooClient;

  users = {
    findByIdForUpdate: async (id: string) =>
      this.userStatus ? ({ id, status: this.userStatus, must_change_password: this.mustChangePassword } as UserRow) : null,
  } as unknown as UserStore;

  uow: UnitOfWork = {
    transaction: (fn) => fn({ users: this.users, ts24Sessions: this.sessions } as Repos),
  };

  seed(sid = SID): string {
    const enc = sealSessionId(KEY, sid);
    this.rows.set(actor.id, {
      userId: actor.id,
      sessionIdEnc: enc,
      odooUid: 7,
      odooLogin: 'nv@example.com',
      odooName: 'Nhân viên',
      checkedAt: '2026-12-06T00:00:00.000Z',
    });
    return enc;
  }
}

let fake: Fake;
let service: Ts24SessionService;
beforeEach(() => {
  fake = new Fake();
  let t = 1000;
  service = new Ts24SessionService({
    odoo: () => fake.odoo,
    sessions: fake.sessions,
    uow: fake.uow,
    sessionKey: () => KEY,
    now: () => (t += 5),
  });
});

describe('login', () => {
  it('lưu session_id đã mã hóa, trả loggedIn với tài khoản là email', async () => {
    const st = await service.login(actor, PW);
    expect(fake.calls[0]).toBe('auth:Nv@Example.com:true');
    const row = fake.rows.get(actor.id)!;
    expect(row.sessionIdEnc).not.toBe(SID);
    expect(openSessionId(KEY, row.sessionIdEnc)).toBe(SID);
    expect(st).toMatchObject({ reachable: true, loggedIn: true, odooLogin: 'nv@example.com', odooName: 'Nhân viên' });
    expect(JSON.stringify(st)).not.toContain(SID);
    expect(JSON.stringify(st)).not.toContain(PW);
  });

  it('username Odoo khác email → TS24_LOGIN, không lưu', async () => {
    fake.odooUsername = 'nguoi-khac@example.com';
    await expect(service.login(actor, PW)).rejects.toMatchObject({
      code: 'TS24_LOGIN',
      message: 'Tài khoản TS24 phải trùng email đăng nhập web',
    });
    expect(fake.rows.size).toBe(0);
    expect(fake.calls).toContain(`destroy:${SID}`);
  });

  it('username khác email, destroy lỗi vẫn ném lỗi gốc', async () => {
    fake.odooUsername = 'nguoi-khac@example.com';
    fake.destroyError = new Ts24Error('Không kết nối được TS24, vui lòng thử lại');
    await expect(service.login(actor, PW)).rejects.toMatchObject({ code: 'TS24_LOGIN' });
  });

  it('tài khoản vừa bị khóa → AuthError, không lưu', async () => {
    fake.userStatus = 'locked';
    await expect(service.login(actor, PW)).rejects.toBeInstanceOf(AuthError);
    expect(fake.calls).toContain(`destroy:${SID}`);
    fake.calls.length = 0;
    fake.userStatus = null;
    await expect(service.login(actor, PW)).rejects.toBeInstanceOf(AuthError);
    expect(fake.rows.size).toBe(0);
    expect(fake.calls).toContain(`destroy:${SID}`);
  });

  it('mật khẩu vừa được đặt lại trong lúc đăng nhập TS24: AuthError, không lưu, hủy phiên Odoo', async () => {
    fake.mustChangePassword = true;
    await expect(service.login(actor, PW)).rejects.toBeInstanceOf(AuthError);
    expect(fake.rows.size).toBe(0);
    expect(fake.calls).toContain(`destroy:${SID}`);
  });
});

describe('status', () => {
  it('có phiên còn sống → touch, loggedIn true, đo latency', async () => {
    fake.seed();
    const st = await service.status(actor);
    expect(fake.calls).toEqual([`info:${SID}`, `touch:${actor.id}`]);
    expect(st).toMatchObject({ reachable: true, loggedIn: true, odooLogin: 'nv@example.com' });
    expect(st.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('phiên hết hạn → xóa phiên, loggedIn false kèm versionInfo', async () => {
    fake.seed();
    fake.sessionInfoError = new Ts24AuthError();
    const st = await service.status(actor);
    expect(fake.rows.size).toBe(0);
    expect(fake.calls).toContain('version');
    expect(st).toMatchObject({ reachable: true, loggedIn: false, odooLogin: null, odooName: null, checkedAt: null });
  });

  it('có phiên, Odoo không tới được → reachable false, giữ phiên', async () => {
    fake.seed();
    fake.sessionInfoError = new Ts24Error('Không kết nối được TS24, vui lòng thử lại');
    const st = await service.status(actor);
    expect(st).toMatchObject({ reachable: false, latencyMs: null, loggedIn: true });
    expect(fake.rows.size).toBe(1);
  });

  it('không phiên, Odoo không tới được → reachable false, không ném', async () => {
    fake.versionError = new Ts24Error('Không kết nối được TS24, vui lòng thử lại');
    await expect(service.status(actor)).resolves.toEqual({
      reachable: false,
      latencyMs: null,
      loggedIn: false,
      odooLogin: null,
      odooName: null,
      checkedAt: null,
    });
  });

  it('session_id không giải mã được (đổi khóa) → coi như hết hạn, xóa phiên', async () => {
    fake.seed();
    fake.rows.get(actor.id)!.sessionIdEnc = sealSessionId(randomBytes(32), SID);
    const st = await service.status(actor);
    expect(st).toMatchObject({ reachable: true, loggedIn: false });
    expect(fake.rows.size).toBe(0);
    expect(fake.calls).not.toContain(`info:${SID}`);
  });
});

describe('withSession', () => {
  it('không phiên → Ts24AuthError', async () => {
    await expect(service.withSession(actor, async () => 1)).rejects.toBeInstanceOf(Ts24AuthError);
  });

  it('đưa sid gốc cho fn', async () => {
    fake.seed();
    await expect(service.withSession(actor, async (sid) => sid)).resolves.toBe(SID);
  });

  it('fn ném Ts24AuthError → xóa phiên đó rồi ném lại', async () => {
    fake.seed();
    await expect(
      service.withSession(actor, async () => {
        throw new Ts24AuthError();
      }),
    ).rejects.toBeInstanceOf(Ts24AuthError);
    expect(fake.rows.size).toBe(0);
  });

  it('đã đăng nhập lại (sessionIdEnc mới) khi fn ném Ts24AuthError → phiên mới còn nguyên', async () => {
    fake.seed();
    await expect(
      service.withSession(actor, async () => {
        fake.seed('new-sid');
        throw new Ts24AuthError();
      }),
    ).rejects.toBeInstanceOf(Ts24AuthError);
    expect(openSessionId(KEY, fake.rows.get(actor.id)!.sessionIdEnc)).toBe('new-sid');
  });

  it('session_id không giải mã được → Ts24AuthError, xóa phiên, không lộ lỗi mã hóa', async () => {
    fake.seed();
    const other = new Ts24SessionService({
      odoo: () => fake.odoo,
      sessions: fake.sessions,
      uow: fake.uow,
      sessionKey: () => randomBytes(32),
    });
    await expect(other.withSession(actor, async () => 1)).rejects.toBeInstanceOf(Ts24AuthError);
    expect(fake.rows.size).toBe(0);
  });
});

describe('logout', () => {
  it('destroy lỗi mạng vẫn xóa phiên', async () => {
    fake.seed();
    fake.destroyError = new Ts24Error('Không kết nối được TS24, vui lòng thử lại');
    await service.logout(actor);
    expect(fake.calls).toContain(`destroy:${SID}`);
    expect(fake.rows.size).toBe(0);
  });

  it('được phép: xóa đúng phiên đã đọc', async () => {
    fake.seed();
    await service.logout(actor);
    expect(fake.rows.has(actor.id)).toBe(false);
  });

  it('bị chặn: không xóa phiên đăng nhập lại chạy song song trong lúc destroy', async () => {
    fake.seed();
    const newer = sealSessionId(KEY, 'newer-sid');
    (fake.odoo as unknown as { destroy: () => Promise<void> }).destroy = async () => {
      // Tab khác đăng nhập lại TS24 xong trước khi logout ghi DB.
      fake.rows.set(actor.id, { ...fake.rows.get(actor.id)!, sessionIdEnc: newer });
    };
    await service.logout(actor);
    expect(fake.rows.get(actor.id)?.sessionIdEnc).toBe(newer);
  });
});
