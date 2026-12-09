'use client';

import type { Ts24OptionField, Ts24Pick } from '@ts24-htkh/shared';
import { useCallback, useRef, useState } from 'react';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { isTs24Auth } from './ts24-errors';

type Loaded = { items: Ts24Pick[]; truncated: boolean };
const cache = new Map<Ts24OptionField, Loaded>();

/** Gọi khi đăng xuất TS24: danh sách nạp bằng phiên cũ không còn đáng tin. */
export const clearOdooOptions = () => cache.clear();

export function useOdooOptions(field: Ts24OptionField, onAuthLost: () => void) {
  const [, rerender] = useState(0);
  const authRef = useRef(onAuthLost);
  authRef.current = onAuthLost;
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    if (cache.has(field)) return;
    setError(null);
    apiClient.ts24
      .options(field)
      .then((r) => {
        cache.set(field, r);
        rerender((n) => n + 1);
      })
      .catch((e: unknown) => (isTs24Auth(e) ? authRef.current() : setError(errorMessage(e))));
  }, [field]);
  const hit = cache.get(field);
  return { items: hit?.items ?? null, truncated: hit?.truncated ?? false, error, load };
}
