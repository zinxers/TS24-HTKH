'use client';

import type { Ts24OptionField, Ts24Pick } from '@ts24-htkh/shared';
import { useCallback, useRef, useState } from 'react';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { isTs24Auth } from './ts24-errors';

type Loaded = { items: Ts24Pick[]; truncated: boolean };
const cache = new Map<Ts24OptionField, Loaded>();
let generation = 0;

/** Gọi khi đăng xuất TS24 hoặc có người đăng nhập: danh sách nạp bằng phiên cũ không còn đáng tin, kể cả phản hồi về sau. */
export function clearOdooOptions() {
  generation++;
  cache.clear();
}

/** `onAuthLost` trả `true` khi đã đăng nhập lại: nạp lại danh sách, an toàn vì chỉ đọc. */
export function useOdooOptions(field: Ts24OptionField, onAuthLost: () => void | Promise<boolean>) {
  const [, rerender] = useState(0);
  const authRef = useRef(onAuthLost);
  authRef.current = onAuthLost;
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    function load() {
      if (cache.has(field)) return;
      setError(null);
      const mine = generation;
      apiClient.ts24
        .options(field)
        .then((r) => {
          if (mine !== generation) return;
          cache.set(field, r);
          rerender((n) => n + 1);
        })
        .catch(async (e: unknown) => {
          if (!isTs24Auth(e)) return setError(errorMessage(e));
          if (await authRef.current()) load();
        });
    },
    [field],
  );
  const hit = cache.get(field);
  return { items: hit?.items ?? null, truncated: hit?.truncated ?? false, error, load };
}
