import type { AuditEntry, UpdateUserPatch, UserRow } from '@ts24-htkh/db';
import { AVATAR_MAX_BYTES, type CurrentUser } from '@ts24-htkh/shared';
import { StorageError, type FileStorage } from '@ts24-htkh/storage';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { AuthError, NotFoundError, ValidationError } from '../../errors';
import type { Repos, UnitOfWork, UserStore } from '../../unit-of-work';
import { AvatarService } from './avatar.service';

const actor = (avatarKey: string | null = null): CurrentUser => ({
  id: 'U',
  email: 'u@example.com',
  fullName: 'Người Dùng',
  role: 'staff',
  teamId: 't1',
  avatarKey,
});

const jpeg = (size: number): Uint8Array => {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff]);
  return bytes;
};

const ROW = {
  id: 'U',
  email: 'u@example.com',
  full_name: 'Người Dùng',
  role: 'staff',
  team_id: 't1',
  status: 'active',
  avatar_key: null,
} as UserRow;

/** Kho và DB giả dùng chung một nhật ký để kiểm thứ tự. */
class Fake {
  log: string[] = [];
  files = new Map<string, Uint8Array>();
  audits: AuditEntry[] = [];
  row: UserRow | null = ROW;
  failPut: Error | null = null;
  failRemove: Error | null = null;
  failTx: Error | null = null;
  /** DB đã commit nhưng kết nối đứt trước khi báo về. */
  lostAck: Error | null = null;
  failRead: Error | null = null;
  private keys = 0;

  storage: FileStorage = {
    put: async (path, bytes) => {
      this.log.push(`put ${path}`);
      if (this.failPut) throw this.failPut;
      this.files.set(path, bytes);
    },
    get: async (path) => {
      this.log.push(`get ${path}`);
      return this.files.get(path) ?? null;
    },
    remove: async (path) => {
      this.log.push(`remove ${path}`);
      if (this.failRemove) throw this.failRemove;
      this.files.delete(path);
    },
  };

  private users = {
    findById: async (id: string) => {
      if (this.failRead) throw this.failRead;
      return this.row?.id === id ? this.row : null;
    },
    findByIdForUpdate: async (id: string) => (this.row?.id === id ? this.row : null),
    update: async (_id: string, patch: UpdateUserPatch) => {
      this.row = { ...this.row!, avatar_key: patch.avatarKey ?? null };
      return this.row;
    },
  } as unknown as UserStore;

  uow: UnitOfWork = {
    transaction: async (fn) => {
      this.log.push('begin');
      const row = this.row;
      const audits = [...this.audits];
      try {
        const audit = { record: async (e: AuditEntry) => void this.audits.push(e) };
        const result = await fn({ users: this.users, audit } as unknown as Repos);
        if (this.failTx) throw this.failTx;
        this.log.push('commit');
        if (!this.lostAck) return result;
      } catch (e) {
        this.row = row;
        this.audits = audits;
        throw e;
      }
      throw this.lostAck;
    },
  };

  service = new AvatarService({
    users: this.users,
    uow: this.uow,
    storage: this.storage,
    newKey: () => `moi${++this.keys}`,
  });

  withAvatar(key: string) {
    this.row = { ...this.row!, avatar_key: key };
    this.files.set(`U/${key}.jpg`, jpeg(10));
  }
}

let fake: Fake;
let warn: MockInstance;
beforeEach(() => {
  fake = new Fake();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('set: kiểm dữ liệu', () => {
  it.each([
    ['0 byte', new Uint8Array(0)],
    ['quá 100 KB', jpeg(102_401)],
    ['sai chữ ký', new Uint8Array([0x89, 0x50, 0x4e, 0x47])],
    ['thiếu byte chữ ký', new Uint8Array([0xff, 0xd8])],
  ])('%s → ValidationError, không gọi Storage hay DB', async (_name, bytes) => {
    await expect(fake.service.set(actor(), bytes)).rejects.toThrow(ValidationError);
    expect(fake.log).toEqual([]);
  });

  it('đúng 102400 byte thì nhận', async () => {
    expect(AVATAR_MAX_BYTES).toBe(102_400);
    expect((await fake.service.set(actor(), jpeg(102_400))).avatarKey).toBe('moi1');
  });
});

describe('set', () => {
  it('ghi file trước transaction, đổi avatar_key, ghi audit, rồi xóa file cũ', async () => {
    fake.withAvatar('cu');
    const user = await fake.service.set(actor('cu'), jpeg(10));
    expect(user).toEqual(actor('moi1'));
    expect(fake.log).toEqual(['put U/moi1.jpg', 'begin', 'commit', 'remove U/cu.jpg']);
    expect([...fake.files.keys()]).toEqual(['U/moi1.jpg']);
    expect(fake.audits).toEqual([{ actorId: 'U', action: 'avatar.set', targetId: 'U' }]);
  });

  it('chưa có ảnh thì không xóa gì', async () => {
    await fake.service.set(actor(), jpeg(10));
    expect(fake.log).toEqual(['put U/moi1.jpg', 'begin', 'commit']);
  });

  it('put lỗi: dọn file có thể đã ghi, DB và audit không đổi', async () => {
    fake.withAvatar('cu');
    fake.failPut = new StorageError('kho lỗi');
    await expect(fake.service.set(actor('cu'), jpeg(10))).rejects.toBe(fake.failPut);
    expect(fake.row?.avatar_key).toBe('cu');
    expect(fake.audits).toEqual([]);
    expect(fake.log).toEqual(['put U/moi1.jpg', 'remove U/moi1.jpg']);
    expect([...fake.files.keys()]).toEqual(['U/cu.jpg']);
  });

  it('transaction lỗi: xóa file mới, giữ file cũ, ném đúng lỗi gốc', async () => {
    fake.withAvatar('cu');
    fake.failTx = new Error('DB lỗi');
    await expect(fake.service.set(actor('cu'), jpeg(10))).rejects.toBe(fake.failTx);
    expect([...fake.files.keys()]).toEqual(['U/cu.jpg']);
    expect(fake.row?.avatar_key).toBe('cu');
  });

  it('transaction lỗi và xóa file mới cũng lỗi: vẫn ném lỗi gốc', async () => {
    fake.failTx = new Error('DB lỗi');
    fake.failRemove = new StorageError('kho lỗi');
    await expect(fake.service.set(actor(), jpeg(10))).rejects.toBe(fake.failTx);
  });

  it('commit xong nhưng mất tín hiệu: giữ file mới đang dùng, vẫn ném lỗi gốc', async () => {
    fake.lostAck = new Error('đứt kết nối');
    await expect(fake.service.set(actor(), jpeg(10))).rejects.toBe(fake.lostAck);
    expect([...fake.files.keys()]).toEqual([`U/${fake.row!.avatar_key}.jpg`]);
  });

  it('transaction lỗi và không đọc lại được DB: giữ file mới, ném lỗi gốc', async () => {
    fake.failTx = new Error('DB lỗi');
    fake.failRead = new Error('DB chết');
    await expect(fake.service.set(actor(), jpeg(10))).rejects.toBe(fake.failTx);
    expect([...fake.files.keys()]).toEqual(['U/moi1.jpg']);
  });

  it('tài khoản vừa bị xóa: AuthError, dọn file mới', async () => {
    fake.row = null;
    await expect(fake.service.set(actor(), jpeg(10))).rejects.toThrow(AuthError);
    expect(fake.files.size).toBe(0);
  });

  it('tài khoản vừa bị khóa: AuthError, dọn file mới, không audit', async () => {
    fake.withAvatar('cu');
    fake.row = { ...fake.row!, status: 'locked' };
    await expect(fake.service.set(actor('cu'), jpeg(10))).rejects.toThrow(AuthError);
    expect([...fake.files.keys()]).toEqual(['U/cu.jpg']);
    expect(fake.row?.avatar_key).toBe('cu');
    expect(fake.audits).toEqual([]);
  });

  it('xóa file cũ lỗi: vẫn thành công, cảnh báo không chứa bí mật', async () => {
    fake.withAvatar('cu');
    fake.failRemove = new Error('khoa-bi-mat');
    expect((await fake.service.set(actor('cu'), jpeg(10))).avatarKey).toBe('moi1');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls.flat().map(String).join(' ')).not.toContain('khoa-bi-mat');
  });

  it('file cũ lấy theo hàng đã khóa trong transaction, không theo actor', async () => {
    fake.withAvatar('trong-db');
    fake.files.set('U/trong-phien.jpg', jpeg(10));
    await fake.service.set(actor('trong-phien'), jpeg(10));
    expect([...fake.files.keys()].sort()).toEqual(['U/moi1.jpg', 'U/trong-phien.jpg']);
  });

  it('hai lần tải từ cùng phiên cũ: còn đúng file đang dùng', async () => {
    const stale = actor(null);
    await fake.service.set(stale, jpeg(10));
    await fake.service.set(stale, jpeg(20));
    expect([...fake.files.keys()]).toEqual([`U/${fake.row!.avatar_key}.jpg`]);
  });
});

describe('remove', () => {
  it('đặt null, ghi audit, xóa file', async () => {
    fake.withAvatar('cu');
    expect(await fake.service.remove(actor('cu'))).toEqual(actor(null));
    expect(fake.log).toEqual(['begin', 'commit', 'remove U/cu.jpg']);
    expect(fake.audits).toEqual([{ actorId: 'U', action: 'avatar.remove', targetId: 'U' }]);
  });

  it('đã null: không audit, không gọi Storage', async () => {
    expect(await fake.service.remove(actor('trong-phien'))).toEqual(actor(null));
    expect(fake.audits).toEqual([]);
    expect(fake.log).toEqual(['begin', 'commit']);
  });

  it('xóa file lỗi: vẫn thành công', async () => {
    fake.withAvatar('cu');
    fake.failRemove = new StorageError('kho lỗi');
    expect((await fake.service.remove(actor('cu'))).avatarKey).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('read', () => {
  const other: CurrentUser = { ...actor(), id: 'khac' };

  it('người khác xem được, kể cả ảnh của tài khoản bị khóa', async () => {
    fake.withAvatar('cu');
    fake.row = { ...fake.row!, status: 'locked' };
    expect(await fake.service.read(other, 'U')).toEqual(jpeg(10));
  });

  it('đã xóa, không có ảnh, hoặc Storage không có file → NotFoundError', async () => {
    await expect(fake.service.read(other, 'U')).rejects.toThrow(NotFoundError);
    expect(fake.log).toEqual([]);
    fake.row = { ...ROW, avatar_key: 'mat-file' };
    await expect(fake.service.read(other, 'U')).rejects.toThrow(NotFoundError);
    fake.row = null;
    await expect(fake.service.read(other, 'U')).rejects.toThrow(NotFoundError);
  });
});
