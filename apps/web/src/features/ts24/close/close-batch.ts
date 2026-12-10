import { TS24_CLOSE_BATCH } from '@ts24-htkh/shared';
import { errorMessage } from '../../../lib/errors';
import { isTs24Auth } from '../ts24-errors';

export type CloseState = { state: 'wait' | 'busy' | 'ok' | 'err'; error?: string };

/**
 * Đóng theo lô TS24_CLOSE_BATCH. `TS24_AUTH`: hỏi đăng nhập rồi gửi lại đúng lô đó (lô chưa được đóng, lô trước đã ok
 * không gửi lại); Hủy đăng nhập thì dừng, lô đang dở về `wait`. Lỗi khác chỉ đánh dấu lô lỗi, lô sau vẫn chạy.
 */
export async function runClose(opts: {
  ids: number[];
  send: (ids: number[]) => Promise<{ closed: number[] }>;
  onAuth: () => Promise<boolean>;
  onUpdate: (ids: number[], s: CloseState) => void;
}): Promise<void> {
  const { ids, send, onAuth, onUpdate } = opts;
  for (let i = 0; i < ids.length; i += TS24_CLOSE_BATCH) {
    const group = ids.slice(i, i + TS24_CLOSE_BATCH);
    for (;;) {
      onUpdate(group, { state: 'busy' });
      try {
        const { closed } = await send(group);
        for (const id of group)
          onUpdate([id], closed.includes(id) ? { state: 'ok' } : { state: 'err', error: 'TS24 chưa đóng ticket này' });
        break;
      } catch (e) {
        if (!isTs24Auth(e)) {
          onUpdate(group, { state: 'err', error: errorMessage(e) });
          break;
        }
        if (!(await onAuth())) return void onUpdate(group, { state: 'wait' });
      }
    }
  }
}
