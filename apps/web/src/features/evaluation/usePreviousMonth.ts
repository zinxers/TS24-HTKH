'use client';

import { type EvaluationView, scheduleMonthShift, type YearMonth } from '@ts24-htkh/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PendingAction } from '../../components/useConfirmAction';
import { ApiError, apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { monthText } from './labels';
import { fillRows, hasInput, previousFill } from './previous-month';
import type { EvaluationDraft } from './useEvaluationDraft';

interface Params {
  month: YearMonth;
  view: EvaluationView | null;
  draft: EvaluationDraft;
  ask: (action: PendingAction) => void;
  setError: (message: string | null) => void;
  leave: () => void;
}

/** Điền bảng đang chấm bằng đánh giá tháng liền trước. Chỉ điền trên màn hình, ghi khi bấm Lưu. */
export function usePreviousMonth(p: Params) {
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Ô nhập không khóa lúc đang tải: tải xong phải xét số vừa gõ, không phải số lúc bấm nút.
  const latest = useRef(p);
  useEffect(() => {
    latest.current = p;
  });

  const load = async () => {
    const from = scheduleMonthShift(p.month, -1);
    setLoading(true);
    setNotice(null);
    p.setError(null);
    try {
      const previous = await apiClient.evaluation.get(from);
      const { view, draft } = latest.current;
      if (!view) return;
      const { edits, filled, missing } = previousFill(view, previous, draft);
      if (!filled) return setNotice(`Tháng ${monthText(from)} chưa có đánh giá cho người nào trong bảng.`);
      const fill = () => {
        for (const e of edits) draft.edit(e.userId, e.patch);
        const left = missing.length ? ` Không có điểm tháng trước: ${missing.join(', ')}.` : '';
        setNotice(`Đã điền đánh giá tháng ${monthText(from)} cho ${filled} người. Kiểm tra rồi bấm Lưu.${left}`);
      };
      if (!hasInput(view, draft)) return fill();
      p.ask({
        title: `Thay bằng đánh giá tháng ${monthText(from)}?`,
        message: `Bảng tháng ${monthText(p.month)} đã có dữ liệu. Điểm, Loại C và phần công việc sẽ bị thay. Chưa ghi vào hệ thống tới khi bấm Lưu.`,
        confirmLabel: 'Tải và thay',
        run: async () => fill(),
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) p.leave();
      else p.setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return {
    canLoad: !!p.view && fillRows(p.view).length > 0,
    loading,
    load,
    notice,
    clearNotice: useCallback(() => setNotice(null), []),
  };
}
