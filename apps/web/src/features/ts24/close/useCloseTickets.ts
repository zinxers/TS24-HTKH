'use client';

import { useEffect, useState } from 'react';
import type { Ts24Mine } from '@ts24-htkh/shared';
import { ApiError, apiClient } from '../../../lib/api-client';
import { useCurrentUser } from '../../../lib/current-user';
import { errorMessage } from '../../../lib/errors';
import { isTs24Auth } from '../ts24-errors';
import { runClose, type CloseState } from './close-batch';

/** Màn Đóng ticket: nạp danh sách (đồng bộ stage khi đã đăng nhập TS24), chọn, đóng theo lô. */
export function useCloseTickets({ onAuth }: { onAuth: () => Promise<boolean> }) {
  const { leave } = useCurrentUser();
  const [mine, setMine] = useState<Ts24Mine | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [states, setStates] = useState<Record<number, CloseState>>({});
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  useEffect(() => {
    setLoadError(null);
    void (async () => {
      try {
        // Chưa đăng nhập TS24 thì đọc không đồng bộ, không tự mở hộp đăng nhập.
        const m = await apiClient.ts24.mine(true).catch((e: unknown) => {
          if (isTs24Auth(e)) return apiClient.ts24.mine(false);
          throw e;
        });
        setMine(m);
        if (m.synced.length > 0) window.dispatchEvent(new Event('ts24:tickets-changed')); // làm mới số ticket mở ở thanh trên
        setChecked(new Set(m.items.filter((t) => t.status === 'created' && /^mới$/i.test(t.stage ?? '')).map((t) => t.odooId)));
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return void leave();
        setLoadError(errorMessage(e));
      }
    })();
  }, [leave, reloadKey]);

  const toggle = (id: number) =>
    setChecked((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const pending = (mine?.items ?? []).filter((t) => t.status === 'created' && checked.has(t.odooId) && states[t.odooId]?.state !== 'ok');

  async function closeSelected(): Promise<void> {
    const ids = pending.map((t) => t.odooId);
    if (ids.length === 0) return;
    setRunning(true);
    setSummary(null);
    const result = new Map<number, CloseState['state']>();
    await runClose({
      ids,
      send: apiClient.ts24.closeTickets,
      onAuth,
      onUpdate: (group, s) => {
        for (const id of group) result.set(id, s.state);
        setStates((all) => ({ ...all, ...Object.fromEntries(group.map((id) => [id, s])) }));
      },
    });
    const res = [...result.values()];
    setSummary(`Đã đóng ${res.filter((s) => s === 'ok').length} ticket; lỗi ${res.filter((s) => s === 'err').length} ticket.`);
    setRunning(false);
    if (res.includes('ok')) window.dispatchEvent(new Event('ts24:tickets-changed')); // làm mới số ticket mở ở thanh trên
  }

  return { mine, loadError, retry: () => setReloadKey((k) => k + 1), checked, states, running, summary, pending, toggle, closeSelected };
}
