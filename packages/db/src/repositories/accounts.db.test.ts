import { afterAll, describe, expect, it } from 'vitest';
import type { Sql } from '../client';
import { appSql, inRollback } from '../test/db';
import { AuditLogRepository } from './audit-log.repository';
import { EmailTakenError, EmployeeCodeTakenError, UserRepository } from './user.repository';

afterAll(async () => {
  await appSql().end();
});

async function teamId(tx: Sql, sortOrder: number): Promise<string> {
  const [row] = await tx<{ id: string }[]>`select id from team where sort_order = ${sortOrder}`;
  return row!.id;
}

async function headId(tx: Sql): Promise<string> {
  const [row] = await tx<{ id: string }[]>`select id from app_user where role = 'head' and deleted_at is null`;
  return row!.id;
}

async function newStaff(tx: Sql, email: string, sortOrder = 1, mustChangePassword = false) {
  return new UserRepository(tx).create({
    email,
    fullName: 'Nhân viên thử',
    role: 'staff',
    teamId: await teamId(tx, sortOrder),
    passwordHash: 'hash-gia',
    mustChangePassword,
  });
}

describe('UserRepository: tài khoản', () => {
  it('create rồi findById: có dòng, không có password_hash', async () => {
    await inRollback(appSql(), async (tx) => {
      const created = await newStaff(tx, 'tao.moi@example.com');
      expect(Object.keys(created)).not.toContain('password_hash');
      const found = await new UserRepository(tx).findById(created.id);
      expect(found?.email).toBe('tao.moi@example.com');
      expect(Object.keys(found!)).not.toContain('password_hash');
      const list = await new UserRepository(tx).listActive({});
      expect(list.some((u) => 'password_hash' in u)).toBe(false);
    });
  });

  it('create ghi cờ phải đổi mật khẩu; findById, listActive trả cờ', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const created = await newStaff(tx, 'co.co@example.com', 1, true);
      expect(created.must_change_password).toBe(true);
      expect((await newStaff(tx, 'khong.co@example.com')).must_change_password).toBe(false);
      expect((await users.listActive({})).find((u) => u.id === created.id)?.must_change_password).toBe(true);
    });
  });

  it('create ghi thời điểm đặt mật khẩu chỉ khi có cờ', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      await newStaff(tx, 'co.co@example.com', 1, true);
      await newStaff(tx, 'khong.co@example.com');
      const setAt = (await users.findCredentialsByEmail('co.co@example.com'))!.passwordSetAt;
      expect(Math.abs(Date.parse(setAt!) - Date.now())).toBeLessThan(5000);
      expect((await users.findCredentialsByEmail('khong.co@example.com'))!.passwordSetAt).toBeNull();
    });
  });

  it('create trùng email còn hoạt động → EmailTakenError', async () => {
    await inRollback(appSql(), async (tx) => {
      await newStaff(tx, 'trung.mail@example.com');
      await expect(newStaff(tx, 'trung.mail@example.com')).rejects.toBeInstanceOf(EmailTakenError);
    });
  });

  it('sau khi xóa mềm thì tạo lại được cùng email', async () => {
    await inRollback(appSql(), async (tx) => {
      const first = await newStaff(tx, 'trung.mail@example.com');
      await new UserRepository(tx).softDelete(first.id, await headId(tx));
      await expect(newStaff(tx, 'trung.mail@example.com')).resolves.toBeDefined();
    });
  });

  it('listActive({ teamId }) chỉ trả người team đó, bỏ người đã xóa, có team_name', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const a = await newStaff(tx, 'team2.a@example.com', 2);
      const b = await newStaff(tx, 'team2.b@example.com', 2);
      await newStaff(tx, 'team3.c@example.com', 3);
      await users.softDelete(b.id, await headId(tx));
      const team2 = await teamId(tx, 2);
      const list = await users.listActive({ teamId: team2 });
      expect(list.every((u) => u.team_id === team2)).toBe(true);
      expect(list.map((u) => u.id)).toContain(a.id);
      expect(list.map((u) => u.id)).not.toContain(b.id);
      expect(list.find((u) => u.id === a.id)?.team_name).toBe('Bảo hiểm xã hội và Quản lý nhân sự');
    });
  });

  it('listActive({}) sắp Trưởng phòng trước', async () => {
    await inRollback(appSql(), async (tx) => {
      await newStaff(tx, 'a.sap@example.com');
      const list = await new UserRepository(tx).listActive({});
      expect(list[0]!.role).toBe('head');
      expect(list[0]!.team_name).toBeNull();
    });
  });

  it('softDelete trả true, lần hai trả false', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const u = await newStaff(tx, 'xoa.hai.lan@example.com');
      const actor = await headId(tx);
      expect(await users.softDelete(u.id, actor)).toBe(true);
      expect(await users.softDelete(u.id, actor)).toBe(false);
    });
  });

  it('avatar_key: ghi, đọc ở mọi truy vấn, gỡ về null', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const u = await newStaff(tx, 'anh.dai.dien@example.com');
      const key = '11111111-1111-4111-8111-111111111111';
      expect(u.avatar_key).toBeNull();
      expect((await users.update(u.id, { avatarKey: key })).avatar_key).toBe(key);
      expect((await users.findById(u.id))?.avatar_key).toBe(key);
      expect((await users.findByIdForUpdate(u.id))?.avatar_key).toBe(key);
      expect((await users.listActive({})).find((x) => x.id === u.id)?.avatar_key).toBe(key);
      expect((await users.update(u.id, { avatarKey: null })).avatar_key).toBeNull();
    });
  });

  it('employee_code: giữ số 0 đầu, đọc ở mọi truy vấn, gỡ về null', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const u = await newStaff(tx, 'ma.nv@example.com');
      expect(u.employee_code).toBeNull();
      expect((await users.update(u.id, { employeeCode: '0417' })).employee_code).toBe('0417');
      expect((await users.findById(u.id))?.employee_code).toBe('0417');
      expect((await users.listActive({})).find((x) => x.id === u.id)?.employee_code).toBe('0417');
      expect((await users.update(u.id, { employeeCode: null })).employee_code).toBeNull();
    });
  });

  it('employee_code trùng tài khoản chưa xóa → EmployeeCodeTakenError', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const a = await newStaff(tx, 'ma.a@example.com');
      const b = await newStaff(tx, 'ma.b@example.com');
      await users.update(a.id, { employeeCode: 'TEST-01' });
      await expect(users.update(b.id, { employeeCode: 'TEST-01' })).rejects.toBeInstanceOf(EmployeeCodeTakenError);
    });
  });

  it('xóa mềm một người thì mã dùng lại được', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const a = await newStaff(tx, 'ma.a@example.com');
      const b = await newStaff(tx, 'ma.b@example.com');
      await users.update(a.id, { employeeCode: 'TEST-01' });
      await users.softDelete(a.id, await headId(tx));
      expect((await users.update(b.id, { employeeCode: 'TEST-01' })).employee_code).toBe('TEST-01');
    });
  });

  it('update và setStatus trả dòng mới', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const u = await newStaff(tx, 'sua@example.com');
      const team3 = await teamId(tx, 3);
      const updated = await users.update(u.id, { fullName: 'Tên mới', role: 'manager', teamId: team3 });
      expect([updated.full_name, updated.role, updated.team_id]).toEqual(['Tên mới', 'manager', team3]);
      const locked = await users.setStatus(u.id, 'locked');
      expect(locked.status).toBe('locked');
      expect(Object.keys(locked)).not.toContain('password_hash');
    });
  });
});

describe('AuditLogRepository', () => {
  it('record ghi đủ cột, detail mặc định {}', async () => {
    await inRollback(appSql(), async (tx) => {
      const actor = await headId(tx);
      const audit = new AuditLogRepository(tx);
      await audit.record({ actorId: actor, action: 'account.lock', targetId: actor });
      await audit.record({ actorId: actor, action: 'account.update', targetId: null, detail: { a: 1 } });
      const rows = await tx<{ action: string; target_id: string | null; detail: unknown }[]>`
        select action, target_id, detail from audit_log where actor_id = ${actor} order by created_at`;
      expect(rows.slice(-2)).toEqual([
        { action: 'account.lock', target_id: actor, detail: {} },
        { action: 'account.update', target_id: null, detail: { a: 1 } },
      ]);
    });
  });
});

describe('findByIdForUpdate', () => {
  it('khóa hàng: transaction thứ hai chờ tới khi transaction đầu kết thúc', async () => {
    const id = await headId(appSql());
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let locked!: () => void;
    const lockTaken = new Promise<void>((r) => (locked = r));

    const a = inRollback(appSql(), async (tx) => {
      await new UserRepository(tx).findByIdForUpdate(id);
      locked();
      await held;
    });
    await lockTaken;

    let bDone = false;
    const b = inRollback(appSql(), async (tx) => {
      await new UserRepository(tx).findByIdForUpdate(id);
      bDone = true;
    });
    await new Promise((r) => setTimeout(r, 200));
    expect(bDone).toBe(false);

    release();
    await a;
    await b;
    expect(bDone).toBe(true);
  });

  it('bỏ dòng đã xóa', async () => {
    await inRollback(appSql(), async (tx) => {
      const users = new UserRepository(tx);
      const u = await newStaff(tx, 'khoa.da.xoa@example.com');
      await users.softDelete(u.id, await headId(tx));
      expect(await users.findByIdForUpdate(u.id)).toBeNull();
    });
  });
});
