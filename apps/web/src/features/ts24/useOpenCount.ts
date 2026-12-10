'use client';

import { useEffect, useState } from 'react';
import { apiClient } from '../../lib/api-client';

/** Số ticket của mình chưa đóng; null khi chưa đăng nhập TS24 hoặc lỗi (không mở hộp đăng nhập). */
export function useOpenCount(): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const st = await apiClient.ts24.status();
        const n = st.loggedIn ? (await apiClient.ts24.mine(false)).items.filter((t) => t.status === 'created').length : null;
        if (alive) setCount(n);
      } catch {
        if (alive) setCount(null);
      }
    };
    void load();
    window.addEventListener('ts24:tickets-changed', load);
    return () => {
      alive = false;
      window.removeEventListener('ts24:tickets-changed', load);
    };
  }, []);
  return count;
}
