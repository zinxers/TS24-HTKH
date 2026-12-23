'use client';

import { scheduleMonthShift, type YearMonth } from '@ts24-htkh/shared';
import { useEffect, useState } from 'react';
import { apiClient } from '../../lib/api-client';

/** Tháng đang xem chưa công bố: nút tới tháng liền trước nếu tháng đó đã công bố. Lỗi thì không hiện gì (chỉ là gợi ý). */
export function PublishedHint({ month, onGo }: { month: YearMonth; onGo: (month: YearMonth) => void }) {
  const [found, setFound] = useState<YearMonth | null>(null);
  useEffect(() => {
    let stale = false;
    setFound(null);
    const prev = scheduleMonthShift(month, -1);
    apiClient.schedule.get(prev).then(
      (v) => !stale && v.published && setFound(prev),
      () => {},
    );
    return () => {
      stale = true;
    };
  }, [month]);
  if (!found) return null;
  return (
    <button type="button" className="btn btn-secondary" onClick={() => onGo(found)}>
      Xem tháng {found.slice(5)}/{found.slice(0, 4)} (đã công bố)
    </button>
  );
}
