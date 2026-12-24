'use client';

import { MAX_ROWS_PER_SUBMIT } from '@ts24-htkh/shared';
import { useState } from 'react';
import type { PendingAction } from '../../components/useConfirmAction';
import { ApiError, apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { lineList } from '../../lib/line-list';
import { focusError } from './EntryRow';
import type { SentRow } from './SentList';
import { chunk } from './submit-batches';
import { isBlankRow, toInput, type useKpiDraft } from './useKpiDraft';

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false });

/** Gửi nháp KPI: kiểm trên máy trước, chỉ gửi dòng hợp lệ, chia lượt; dòng sai ở lại kèm lỗi. */
export function useKpiSend(draft: ReturnType<typeof useKpiDraft>, ask: (action: PendingAction) => void, userId: string) {
  const [sent, setSent] = useState<SentRow[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const { rows } = draft;

  function send() {
    const bad = draft.markErrors();
    const badIds = new Set(bad.map((b) => b.rowId));
    const good = rows.filter((r) => !badIds.has(r.rowId) && !isBlankRow(r));
    const first = bad[0];
    if (good.length === 0) {
      if (first?.status === 'error') focusError(first.rowId, Object.fromEntries(first.errors.map((e) => [e.field, e.message])));
      return;
    }
    const batches = chunk(good, MAX_ROWS_PER_SUBMIT);
    const k = batches.length;
    const split = k > 1 ? ` Gửi thành ${k} lượt, mỗi lượt tối đa ${MAX_ROWS_PER_SUBMIT} dòng.` : '';
    ask({
      title: `Gửi ${good.length} dòng?`,
      message: `${good.length} dòng hợp lệ được ghi nhận vào KPI của bạn.${split}`,
      highlight:
        bad.length > 0
          ? `${bad.length} dòng chưa đủ thông tin sẽ ở lại để sửa: dòng ${lineList(rows.flatMap((r, i) => (badIds.has(r.rowId) ? [i + 1] : [])))}.`
          : undefined,
      confirmLabel: `Gửi ${good.length} dòng`,
      run: async () => {
        let x = 0;
        let i = 0;
        try {
          for (const [idx, batch] of batches.entries()) {
            i = idx;
            setProgress(`Đang gửi lượt ${idx + 1}/${k}`);
            const { createdAt, results } = await apiClient.kpi.submit(batch.map(toInput), userId);
            draft.applyResults(results);
            const done = batch.filter((r) => results.some((y) => y.rowId === r.rowId && y.status === 'ok'));
            setSent((prev) => [...done.map((r) => ({ ...toInput(r), when: hhmm(createdAt) })).reverse(), ...prev]);
            x += done.length;
          }
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) throw e;
          const api = e instanceof ApiError ? e : null;
          // Không có phản hồi thì chưa chắc server chưa ghi; gửi lại an toàn vì server bỏ qua row_id đã có.
          const why = api ? errorMessage(e).replace(/\.$/, '') : 'Không kết nối được máy chủ, hãy kiểm tra mạng';
          const refused = api !== null && api.status >= 400 && api.status < 500; // gửi lại y nguyên vẫn bị từ chối
          const text =
            i > 0
              ? `Đã gửi ${x}/${good.length} dòng. ${why}.${refused ? '' : ' Bấm Gửi để gửi tiếp.'}`
              : `Gửi chưa xong ${good.length} dòng, nháp vẫn còn trên máy này. ${why}.${refused ? '' : ' Bấm Gửi để thử lại, dòng đã ghi nhận không bị tính hai lần.'}`;
          throw new ApiError(api?.code ?? 'PARTIAL', api?.status ?? 0, text);
        } finally {
          setProgress(null);
        }
      },
    });
  }

  return { send, sent, progress };
}
