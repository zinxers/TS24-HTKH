import { TS24_CREATE_UNSURE_MSG } from '@ts24-htkh/shared';
import { ApiError } from '../../../lib/api-client';

export type BatchState = 'wait' | 'run' | 'ok' | 'unknown' | 'err';
export type BatchResult = { odooId: number; name: string; warning: string; closed?: boolean; mailed?: boolean | null; contactCreated?: boolean };

/** Một ảnh trong lô. `error` có khi `err`/`unknown`; `result` có khi `ok`. */
export type BatchItem = { id: string; state: BatchState; error?: string; result?: BatchResult };

type Outcome = { state: 'wait' | 'unknown' | 'err'; halve: boolean };

/**
 * Lỗi → trạng thái dòng. Request có thể đã tới server mà không rõ kết quả thì `unknown`:
 * server có thể đã gửi `helpdesk.ticket.create` (email cho khách), nên không bao giờ gửi lại.
 */
function classify(e: unknown): Outcome {
  if (!(e instanceof ApiError)) return { state: 'unknown', halve: true }; // fetch bị ngắt (TypeError)
  if (e.code === 'TS24_AUTH') return { state: 'wait', halve: false };
  if (e.code === 'TS24_UNKNOWN') return { state: 'unknown', halve: false };
  if (e.code === 'TS24') return { state: 'err', halve: true };
  if (e.status >= 500) return { state: 'unknown', halve: true }; // proxy 502/504, hết thời gian function
  return { state: 'err', halve: false };
}

/**
 * Gửi các dòng `wait` theo thứ tự, tối đa `parallel` request cùng lúc; sửa `items` tại chỗ
 * và gọi `onUpdate` với bản sao mỗi khi một dòng đổi trạng thái.
 * - `TS24` hoặc lỗi không rõ kết quả: hạ `parallel` còn một nửa (tối thiểu 1).
 * - `TS24_AUTH`: dòng về `wait`, ngừng lấy dòng mới, chờ request đang bay xong rồi gọi `onAuth()` một lần;
 *   `true` chạy tiếp, `false` kết thúc (dòng còn lại giữ `wait`).
 * - `signal.stopped`: không lấy dòng mới, request đang chạy chạy nốt.
 */
export async function runTicketBatch(opts: {
  items: BatchItem[];
  parallel: number;
  send: (item: BatchItem) => Promise<BatchResult>;
  onAuth: () => Promise<boolean>;
  onUpdate: (item: BatchItem) => void;
  signal: { stopped: boolean };
}): Promise<void> {
  const { items, send, onAuth, onUpdate, signal } = opts;
  let parallel = Math.max(1, Math.floor(opts.parallel));
  let authPaused = false;
  const running = new Set<Promise<void>>();

  const set = (item: BatchItem, patch: Partial<BatchItem>) => {
    Object.assign(item, patch);
    onUpdate({ ...item });
  };

  const launch = (item: BatchItem) => {
    set(item, { state: 'run', error: undefined });
    const p: Promise<void> = send(item)
      .then(
        (result) => set(item, { state: 'ok', result }),
        (e: unknown) => {
          const o = classify(e);
          if (o.halve) parallel = Math.max(1, Math.floor(parallel / 2));
          if (o.state === 'wait') authPaused = true;
          const error = { wait: undefined, unknown: TS24_CREATE_UNSURE_MSG, err: e instanceof Error ? e.message : String(e) }[o.state];
          set(item, { state: o.state, error });
        },
      )
      .finally(() => running.delete(p));
    running.add(p);
  };

  for (;;) {
    while (!signal.stopped && !authPaused && running.size < parallel) {
      const next = items.find((x) => x.state === 'wait');
      if (!next) break;
      launch(next);
    }
    if (running.size > 0) {
      await Promise.race(running);
      continue;
    }
    if (!authPaused || signal.stopped) return;
    authPaused = false;
    if (!(await onAuth())) return;
  }
}
