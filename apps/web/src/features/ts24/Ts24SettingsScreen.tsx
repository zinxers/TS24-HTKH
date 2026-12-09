'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Ts24EmailTemplate, Ts24Settings, Ts24Status, Ts24TemplateKind, Ts24TicketTemplate } from '@ts24-htkh/shared';
import { PageHead } from '../../components/PageHead';
import { PageSkeleton } from '../../components/shell/PageSkeleton';
import { ApiError, apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { errorMessage } from '../../lib/errors';
import { ConnectionCard } from './ConnectionCard';
import { TemplateCard } from './TemplateCard';
import { isTs24Auth } from './ts24-errors';

export function Ts24SettingsScreen({ initialTab }: { initialTab?: Ts24TemplateKind }) {
  const { leave } = useCurrentUser();
  const [status, setStatus] = useState<Ts24Status | null>(null);
  const [settings, setSettings] = useState<Ts24Settings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const apply = useCallback(
    async (s: Ts24Status) => {
      setStatus(s);
      if (!s.loggedIn) return setSettings(null);
      try {
        setSettings(await apiClient.ts24.settings());
      } catch (e) {
        if (isTs24Auth(e)) {
          setStatus({ ...s, loggedIn: false });
          setSettings(null);
        } else if (e instanceof ApiError && e.status === 401) void leave();
        else setLoadError(errorMessage(e));
      }
    },
    [leave],
  );
  const reload = useCallback(
    () =>
      apiClient.ts24.status().then(apply, (e: unknown) => {
        if (e instanceof ApiError && e.status === 401) void leave();
        else setLoadError(errorMessage(e));
      }),
    [apply, leave],
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  const saved = (kind: Ts24TemplateKind, t: Ts24TicketTemplate | Ts24EmailTemplate) =>
    setSettings((s) => s && { ...s, templates: { ...s.templates, [kind]: t } });

  if (!status) return loadError ? <p role="alert">{loadError}</p> : <PageSkeleton />;
  return (
    <>
      <PageHead group="TS24" title="Cấu hình TS24" desc="Kết nối TS24 và Template mặc định khi tạo ticket" />
      {loadError && <p role="alert" className="banner-error">{loadError}</p>}
      <ConnectionCard status={status} onStatus={apply} onAuthLost={() => void reload()} />
      {status.loggedIn && settings && <TemplateCard settings={settings} initialTab={initialTab} onSaved={saved} onAuthLost={() => void reload()} />}
    </>
  );
}
