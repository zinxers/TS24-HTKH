'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Ts24EmailTemplate, Ts24Settings, Ts24Status, Ts24TemplateKind, Ts24TicketTemplate } from '@ts24-htkh/shared';
import { LoadError } from '../../components/LoadError';
import { PageHead } from '../../components/PageHead';
import { PageSkeleton } from '../../components/shell/PageSkeleton';
import { ApiError, apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { errorMessage } from '../../lib/errors';
import { ConnectionCard } from './ConnectionCard';
import { TemplateCard } from './TemplateCard';
import { Ts24LoginDialog } from './Ts24LoginDialog';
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
  const retry = () => {
    setLoadError(null);
    void reload();
  };

  // Hết phiên TS24 khi đang sửa Template: hỏi đăng nhập tại chỗ, không gỡ form để giữ thay đổi chưa lưu.
  const [login, setLogin] = useState(false);
  const loginDone = useRef<((ok: boolean) => void) | null>(null);
  const askLogin = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        loginDone.current = resolve;
        setLogin(true);
      }),
    [],
  );
  useEffect(() => () => loginDone.current?.(false), []);

  const saved = (kind: Ts24TemplateKind, t: Ts24TicketTemplate | Ts24EmailTemplate) =>
    setSettings((s) => s && { ...s, templates: { ...s.templates, [kind]: t } });

  if (!status) return loadError ? <LoadError message={loadError} onRetry={retry} /> : <PageSkeleton />;
  return (
    <>
      <PageHead title="Cấu hình TS24" desc="Kết nối TS24 và Template mặc định khi tạo ticket" />
      {loadError && <LoadError message={loadError} onRetry={retry} />}
      <ConnectionCard status={status} onStatus={apply} onAuthLost={() => void reload()} />
      {status.loggedIn && settings && (
        <TemplateCard settings={settings} initialTab={initialTab} onSaved={saved} onAuthLost={() => void reload()} onTs24Auth={askLogin} />
      )}
      <Ts24LoginDialog
        open={login}
        onDone={(ok) => {
          setLogin(false);
          loginDone.current?.(ok);
          loginDone.current = null;
          if (ok) void reload(); // cập nhật giờ kiểm ở thẻ Kết nối; settings giữ nguyên nên form không bị gỡ
        }}
      />
    </>
  );
}
