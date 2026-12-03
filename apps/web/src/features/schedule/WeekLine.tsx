'use client';

import { useEffect, useState } from 'react';
import { apiClient } from '../../lib/api-client';

/** Dòng "Tuần này" của chính mình theo lịch đã công bố; chưa có lịch hoặc lỗi thì không hiện gì (chỉ là gợi ý). */
export function WeekLine() {
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    let stale = false;
    apiClient.schedule.myWeek().then(
      (l) => !stale && setLine(l),
      () => {},
    );
    return () => {
      stale = true;
    };
  }, []);
  if (!line) return null;
  return (
    <p className="week-line">
      <b>Tuần này:</b> {line}
    </p>
  );
}
