import { TS24_CREATE_UNSURE_MSG } from '@ts24-htkh/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api-client';
import { runTicketBatch, type BatchItem, type BatchResult } from './ticket-batch';

type Call = { item: BatchItem; settled: () => boolean; ok: (r?: Partial<BatchResult>) => void; fail: (e: unknown) => void };

/** `send` giả: mỗi lần gọi treo tới khi test gọi ok/fail; đếm số request đang bay. */
function fakeSend() {
  const calls: Call[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const send = (item: BatchItem) =>
    new Promise<BatchResult>((resolve, reject) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      let settled = false;
      const done = () => ((settled = true), inFlight--);
      calls.push({
        item,
        settled: () => settled,
        ok: (r) => (done(), resolve({ odooId: 1, name: `TICKET/${item.id}`, warning: '', ...r })),
        fail: (e) => (done(), reject(e)),
      });
    });
  return { calls, send, inFlightNow: () => inFlight, max: () => maxInFlight };
}

const items = (n: number): BatchItem[] => Array.from({ length: n }, (_, i) => ({ id: String(i + 1), state: 'wait' }));
const tick = () => new Promise((r) => setTimeout(r, 0));
const ts24 = () => new ApiError('TS24', 502, 'TS24 lỗi');
const auth = () => new ApiError('TS24_AUTH', 401, 'Hết phiên TS24');
const unknown = () => new ApiError('TS24_UNKNOWN', 502, 'Không rõ ticket đã được tạo hay chưa — kiểm tra trên TS24 trước khi tạo lại');

function start(list: BatchItem[], parallel: number, onAuth = vi.fn(async () => true)) {
  const f = fakeSend();
  const signal = { stopped: false };
  const onUpdate = vi.fn();
  const done = runTicketBatch({ items: list, parallel, send: f.send, onAuth, onUpdate, signal });
  return { ...f, signal, onAuth, onUpdate, done };
}

/** Trả lời lần lượt mọi request đang chờ bằng `answer` cho tới khi lô xong. */
async function drain(t: ReturnType<typeof start>, answer: (c: Call) => void) {
  let i = 0;
  for (;;) {
    await tick();
    while (i < t.calls.length && t.calls[i]!.settled()) i++;
    if (i < t.calls.length) answer(t.calls[i++]!);
    else if (t.inFlightNow() === 0) break;
  }
  await t.done;
}

describe('runTicketBatch', () => {
  it('never more than parallel in flight', async () => {
    const list = items(10);
    const t = start(list, 3);
    await tick();
    expect(t.calls).toHaveLength(3);
    await drain(t, (c) => c.ok());
    expect(t.max()).toBe(3);
    expect(list.every((x) => x.state === 'ok')).toBe(true);
    expect(list[0]!.result).toEqual({ odooId: 1, name: 'TICKET/1', warning: '' });
  });

  it('halves parallel on 502, not below 1', async () => {
    const list = items(12);
    const t = start(list, 4);
    await tick();
    t.calls[0]!.fail(ts24()); // 4 -> 2
    await tick();
    expect(t.inFlightNow()).toBe(3); // 3 còn bay, không lấy thêm vì 3 >= 2
    t.calls[1]!.fail(ts24()); // 2 -> 1
    t.calls[2]!.fail(ts24()); // 1 -> 1
    t.calls[3]!.ok();
    let max = 0;
    await drain(t, (c) => ((max = Math.max(max, t.inFlightNow())), c.ok()));
    expect(max).toBe(1); // không xuống dưới 1, không tăng lại
    expect(list.slice(0, 3).map((x) => [x.state, x.error])).toEqual(Array(3).fill(['err', 'TS24 lỗi']));
    expect(t.calls).toHaveLength(12); // lỗi TS24 không gửi lại
  });

  it('runs one at a time after enough 502s', async () => {
    const t = start(items(5), 2);
    await tick();
    t.calls[0]!.fail(ts24()); // 2 -> 1
    t.calls[1]!.ok();
    let max = 0;
    await drain(t, (c) => ((max = Math.max(max, t.inFlightNow())), c.ok()));
    expect(max).toBe(1);
  });

  it('unknown is never re-queued', async () => {
    const list = items(3);
    const t = start(list, 2);
    await tick();
    t.calls[0]!.fail(unknown());
    await drain(t, (c) => c.ok());
    expect(t.calls.map((c) => c.item.id)).toEqual(['1', '2', '3']);
    expect(list[0]).toMatchObject({ state: 'unknown', error: unknown().message });
    expect(list.slice(1).every((x) => x.state === 'ok')).toBe(true);
  });

  it('network rejection is unknown and halves parallel', async () => {
    const list = items(6);
    const t = start(list, 4);
    await tick();
    t.calls[0]!.fail(new TypeError('Failed to fetch')); // 4 -> 2
    await tick();
    expect(t.calls).toHaveLength(4);
    await drain(t, (c) => c.ok());
    expect(list[0]!.state).toBe('unknown');
    expect(t.calls.filter((c) => c.item.id === '1')).toHaveLength(1);
  });

  it('non-JSON 504 is unknown, never resent', async () => {
    const list = items(2);
    const t = start(list, 1);
    await tick();
    t.calls[0]!.fail(new ApiError('INTERNAL', 504, 'Gateway Timeout'));
    await drain(t, (c) => c.ok());
    expect(list.map((x) => x.state)).toEqual(['unknown', 'ok']);
    expect(t.calls).toHaveLength(2);
  });

  it('400 validation is err without halving', async () => {
    const list = items(4);
    const t = start(list, 2);
    await tick();
    t.calls[0]!.fail(new ApiError('VALIDATION', 400, 'Thiếu tiêu đề'));
    await tick();
    expect(t.inFlightNow()).toBe(2);
    await drain(t, (c) => c.ok());
    expect(list[0]).toMatchObject({ state: 'err', error: 'Thiếu tiêu đề' });
  });

  it('auth pauses once and resumes', async () => {
    const list = items(6);
    let release!: (v: boolean) => void;
    const onAuth = vi.fn(() => new Promise<boolean>((r) => (release = r)));
    const t = start(list, 4, onAuth);
    await tick();
    t.calls[0]!.fail(auth());
    await tick();
    expect(list[0]!.state).toBe('wait');
    expect(t.calls).toHaveLength(4); // ngừng lấy ảnh mới
    expect(onAuth).not.toHaveBeenCalled(); // chờ request đang bay
    t.calls[1]!.fail(auth());
    t.calls[2]!.fail(auth());
    t.calls[3]!.fail(auth());
    await tick();
    expect(onAuth).toHaveBeenCalledTimes(1);
    expect(list.slice(0, 4).every((x) => x.state === 'wait')).toBe(true);
    release(true);
    await drain(t, (c) => c.ok());
    expect(onAuth).toHaveBeenCalledTimes(1);
    expect(t.calls.slice(4, 8).map((c) => c.item.id)).toEqual(['1', '2', '3', '4']);
    expect(list.every((x) => x.state === 'ok')).toBe(true);
  });

  it('auth cancelled leaves the rest waiting', async () => {
    const list = items(5);
    const t = start(list, 2, vi.fn(async () => false));
    await tick();
    t.calls[0]!.fail(auth());
    t.calls[1]!.ok();
    await t.done;
    expect(t.onAuth).toHaveBeenCalledTimes(1);
    expect(t.calls).toHaveLength(2);
    expect(list.map((x) => x.state)).toEqual(['wait', 'ok', 'wait', 'wait', 'wait']);
  });

  it('stop lets running requests finish and sends no new ones', async () => {
    const list = items(5);
    const t = start(list, 2);
    await tick();
    t.signal.stopped = true;
    t.calls[0]!.ok();
    await tick();
    expect(t.calls).toHaveLength(2);
    t.calls[1]!.fail(unknown());
    await t.done;
    expect(list.map((x) => x.state)).toEqual(['ok', 'unknown', 'wait', 'wait', 'wait']);
  });

  it.each([
    [new TypeError('Failed to fetch'), 'unknown', TS24_CREATE_UNSURE_MSG],
    [new ApiError('INTERNAL', 504, 'Lỗi hệ thống, vui lòng thử lại'), 'unknown', TS24_CREATE_UNSURE_MSG],
    [new ApiError('TS24', 502, 'x'), 'err', 'x'],
  ])('%s → %s, đúng câu báo', async (e, state, error) => {
    const list = items(1);
    const t = start(list, 1);
    await drain(t, (c) => c.fail(e));
    expect(list[0]).toMatchObject({ state, error });
  });

  it('skips items not waiting and reports every change', async () => {
    const list: BatchItem[] = [{ id: 'a', state: 'ok' }, { id: 'b', state: 'unknown' }, { id: 'c', state: 'wait' }];
    const t = start(list, 4);
    await drain(t, (c) => c.ok());
    expect(t.calls.map((c) => c.item.id)).toEqual(['c']);
    expect(t.onUpdate.mock.calls.map(([x]) => x.state)).toEqual(['run', 'ok']);
  });
});
