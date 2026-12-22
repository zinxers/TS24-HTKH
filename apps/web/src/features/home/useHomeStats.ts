'use client';

import { runningMonthPeriod, type CurrentUser, type IsoDate } from '@ts24-htkh/shared';
import { useEffect, useState } from 'react';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { deptMonthCards, mineCards, weekCards, type StatCard } from './stats';

/** Chỉ gọi endpoint vai trò được phép (backend vẫn là luật): head xem cả phòng, manager xem team mình, ai cũng có `mine`. */
async function load(role: CurrentUser['role'], teamId: string | null, today: IsoDate): Promise<StatCard[]> {
  const p = runningMonthPeriod(today);
  const range = { from: p.start, to: p.end };
  if (role === 'head') {
    const [w, m, o] = await Promise.all([apiClient.kpi.trend('all', 'week'), apiClient.kpi.trend('all', 'month'), apiClient.kpi.overview(range)]);
    return [...weekCards(w, 'dept'), ...deptMonthCards(o, m)];
  }
  if (role === 'manager' && teamId) {
    const [w, mine] = await Promise.all([apiClient.kpi.trend(teamId, 'week'), apiClient.kpi.mine(range)]);
    return [...weekCards(w, 'team'), mineCards(mine, p.start, today)[0]!];
  }
  return mineCards(await apiClient.kpi.mine(range), p.start, today);
}

/** `cards === null && error === null`: đang tải. */
export function useHomeStats(user: CurrentUser, today: IsoDate): { cards: StatCard[] | null; error: string | null; retry: () => void } {
  const [state, setState] = useState<{ cards: StatCard[] | null; error: string | null }>({ cards: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const { role, teamId } = user;

  useEffect(() => {
    let stale = false;
    setState({ cards: null, error: null });
    load(role, teamId, today).then(
      (cards) => !stale && setState({ cards, error: null }),
      (e: unknown) => !stale && setState({ cards: null, error: errorMessage(e) }),
    );
    return () => {
      stale = true;
    };
  }, [role, teamId, today, reloadKey]);

  return { ...state, retry: () => setReloadKey((k) => k + 1) };
}
