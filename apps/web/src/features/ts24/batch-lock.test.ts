import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeLocks } from '../../test/fake-locks';
import { batchLockName, batchRunning, holdBatchLock } from './batch-lock';

describe('batch-lock', () => {
  let uninstall = () => {};
  beforeEach(() => void (uninstall = installFakeLocks()));
  afterEach(() => uninstall());

  it('tên khóa lô Excel giữ như bản cũ, để tab mở từ trước vẫn thấy nhau', () => {
    expect(batchLockName('excel', 'u1')).toBe('ts24-htkh:ts24-batch:u1');
    expect(batchLockName('draft', 'u1')).toBe('ts24-htkh:ts24-draft-batch:u1');
  });

  it.each(['excel', 'draft'] as const)('%s: giữ khóa thì đang chạy, nhả thì hết', async (kind) => {
    const release = holdBatchLock(kind, 'u1');
    expect(await batchRunning('u1')).toBe(true);
    release();
    await Promise.resolve();
    expect(await batchRunning('u1')).toBe(false);
  });

  it('khóa của người khác không tính', async () => {
    holdBatchLock('excel', 'u2');
    expect(await batchRunning('u1')).toBe(false);
  });

  it('trình duyệt lỗi khi hỏi khóa: không ném, coi như không có lô', async () => {
    vi.spyOn(navigator.locks, 'query').mockRejectedValue(new Error('hỏng'));
    expect(await batchRunning('u1')).toBe(false);
  });
});

it('trình duyệt không có navigator.locks: không ném, coi như không có lô', async () => {
  expect(navigator.locks).toBeUndefined();
  const release = holdBatchLock('draft', 'u1');
  expect(await batchRunning('u1')).toBe(false);
  release();
});
