import { AVATAR_MAX_BYTES, type CurrentUser } from '@ts24-htkh/shared';
import { StorageError, type FileStorage } from '@ts24-htkh/storage';
import { randomUUID } from 'node:crypto';
import { NotFoundError, ValidationError } from '../../errors';
import type { UnitOfWork, UserStore } from '../../unit-of-work';
import { MSG_NOT_FOUND } from '../accounts/account.policy';
import { toCurrentUser } from '../auth/auth.dto';
import { AvatarPolicy } from './avatar.policy';

export interface AvatarServiceDeps {
  users: UserStore;
  uow: UnitOfWork;
  storage: FileStorage;
  newKey?: () => string;
}

const MSG_NOT_JPEG = 'Ảnh phải là JPEG';
const MSG_SIZE = 'Ảnh sau khi thu nhỏ tối đa 100 KB';
const MSG_NO_AVATAR = 'Không có ảnh đại diện';

const pathOf = (userId: string, key: string) => `${userId}/${key}.jpg`;
const isJpeg = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/** Mỗi lần tải lên một khóa mới, không ghi đè; `app_user.avatar_key` trỏ file hiện tại. */
export class AvatarService {
  constructor(private readonly deps: AvatarServiceDeps) {}

  async set(actor: CurrentUser, bytes: Uint8Array): Promise<CurrentUser> {
    AvatarPolicy.assert(actor, 'avatar.set', actor.id);
    if (bytes.length > AVATAR_MAX_BYTES) throw new ValidationError(MSG_SIZE);
    if (!isJpeg(bytes)) throw new ValidationError(MSG_NOT_JPEG);
    const key = (this.deps.newKey ?? randomUUID)();
    try {
      // Trong try: put quá hạn vẫn có thể đã ghi file.
      await this.deps.storage.put(pathOf(actor.id, key), bytes, 'image/jpeg');
      return await this.change(actor, key);
    } catch (error) {
      if (!(await this.mayBeInUse(actor.id, key))) await this.tryRemove(pathOf(actor.id, key));
      throw error;
    }
  }

  async remove(actor: CurrentUser): Promise<CurrentUser> {
    AvatarPolicy.assert(actor, 'avatar.set', actor.id);
    return this.change(actor, null);
  }

  async read(actor: CurrentUser, userId: string): Promise<Uint8Array> {
    AvatarPolicy.assert(actor, 'avatar.view', userId);
    const key = (await this.deps.users.findById(userId))?.avatar_key;
    const bytes = key ? await this.deps.storage.get(pathOf(userId, key)) : null;
    if (!bytes) throw new NotFoundError(MSG_NO_AVATAR);
    return bytes;
  }

  /** Khóa cũ lấy từ hàng đã khóa: hai lần tải song song không xóa nhầm file đang dùng. */
  private async change(actor: CurrentUser, key: string | null): Promise<CurrentUser> {
    const { oldKey, user } = await this.deps.uow.transaction(async ({ users, audit }) => {
      const me = await users.findByIdForUpdate(actor.id);
      if (!me) throw new NotFoundError(MSG_NOT_FOUND);
      if (me.avatar_key === key) return { oldKey: null, user: toCurrentUser(me) };
      const updated = await users.update(actor.id, { avatarKey: key });
      await audit.record({ actorId: actor.id, action: key ? 'avatar.set' : 'avatar.remove', targetId: actor.id });
      return { oldKey: me.avatar_key, user: toCurrentUser(updated) };
    });
    if (oldKey) await this.tryRemove(pathOf(actor.id, oldKey));
    return user;
  }

  /** Kết nối có thể đứt sau khi DB đã commit: đọc lại; không đọc được thì coi như đang dùng. */
  private async mayBeInUse(userId: string, key: string): Promise<boolean> {
    try {
      return (await this.deps.users.findById(userId))?.avatar_key === key;
    } catch {
      return true;
    }
  }

  /** File mồ côi chấp nhận được (không route nào trả nó ra): lỗi xóa chỉ ghi cảnh báo. */
  private async tryRemove(path: string): Promise<void> {
    try {
      await this.deps.storage.remove(path);
    } catch (error) {
      // Chỉ StorageError có thông báo chắc chắn không chứa bí mật.
      console.warn(`Không xóa được file ảnh đại diện ${path}`, error instanceof StorageError ? error.message : '');
    }
  }
}
