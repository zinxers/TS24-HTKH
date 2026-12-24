import type { CurrentUser } from '@ts24-htkh/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthError } from '../../errors';
import { lockActor, lockActorAndTarget } from './lock-actor';
import { fakeActors } from './lock-actor.fakes';

const user = (id: string): CurrentUser => ({
  id,
  email: `${id}@example.com`,
  fullName: `Tên ${id}`,
  role: 'manager',
  teamId: 'team-1',
  avatarKey: null,
});
const expired = new AuthError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');

let fake: ReturnType<typeof fakeActors>;
beforeEach(() => {
  fake = fakeActors(user('a'), user('b'));
});

describe('lockActor', () => {
  it('trả vai trò, team, họ tên đang có trong DB, không phải của request', async () => {
    fake.rows.set('a', { ...fake.rows.get('a')!, role: 'staff', team_id: 'team-2', full_name: 'Tên mới' });
    await expect(lockActor(fake.users, 'a')).resolves.toEqual({
      ...user('a'),
      role: 'staff',
      teamId: 'team-2',
      fullName: 'Tên mới',
    });
    expect(fake.locks).toEqual(['a']);
  });

  it.each([
    ['đã xóa', { deleted_at: '2026-12-01T00:00:00.000Z' }],
    ['bị khóa', { status: 'locked' }],
  ])('%s → AuthError', async (_name, patch) => {
    fake.rows.set('a', { ...fake.rows.get('a')!, ...patch });
    await expect(lockActor(fake.users, 'a')).rejects.toEqual(expired);
  });
});

describe('lockActorAndTarget', () => {
  it.each([
    ['b', 'a'],
    ['a', 'b'],
  ])('khóa theo thứ tự id: %s thao tác %s', async (actorId, targetId) => {
    const { me, target } = await lockActorAndTarget(fake.users, actorId, targetId);
    expect(fake.locks).toEqual(['a', 'b']);
    expect(me.id).toBe(actorId);
    expect(target!.id).toBe(targetId);
  });

  it('chính mình: khóa một lần', async () => {
    const { me, target } = await lockActorAndTarget(fake.users, 'a', 'a');
    expect(fake.locks).toEqual(['a']);
    expect(target!.id).toBe(me.id);
  });

  it('đích không có → target null', async () => {
    await expect(lockActorAndTarget(fake.users, 'a', 'khong')).resolves.toEqual({ me: user('a'), target: null });
  });

  it('người thao tác bị khóa → AuthError dù đích hợp lệ', async () => {
    fake.rows.set('a', { ...fake.rows.get('a')!, status: 'locked' });
    await expect(lockActorAndTarget(fake.users, 'a', 'b')).rejects.toEqual(expired);
  });
});
