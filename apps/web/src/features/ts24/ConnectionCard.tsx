'use client';

import { useState, type FormEvent } from 'react';
import type { Ts24Status } from '@ts24-htkh/shared';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ApiError, apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { useCurrentUser } from '../../lib/current-user';
import { useConfirmAction } from '../accounts/useConfirmAction';

const hhmm = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(iso),
  );

interface Props {
  status: Ts24Status;
  onStatus: (s: Ts24Status) => Promise<void>;
  /** Phiên TS24 hết hạn: tải lại trạng thái. */
  onAuthLost: () => void;
}

export function ConnectionCard({ status, onStatus, onAuthLost }: Props) {
  const { me } = useCurrentUser();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const action = useConfirmAction(onAuthLost);

  async function run(fn: () => Promise<Ts24Status>) {
    setBusy(true);
    setError(null);
    try {
      await onStatus(await fn());
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onAuthLost();
      setError(errorMessage(e));
    } finally {
      setPw('');
      setBusy(false);
    }
  }
  const login = (e: FormEvent) => {
    e.preventDefault();
    void run(() => apiClient.ts24.login(pw));
  };
  const check = <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void run(apiClient.ts24.status)}>Kiểm tra lại</button>;

  return (
    <section className="ts24-card" aria-labelledby="ts24-conn">
      <h2 id="ts24-conn">Kết nối TS24</h2>
      {!status.reachable ? (
        <p>Không kết nối được TS24</p>
      ) : status.loggedIn ? (
        <p>
          <b>Đã đăng nhập</b> – tài khoản <b>{status.odooLogin}</b> ({status.odooName})
          {status.checkedAt && ` · kiểm tra lúc ${hhmm(status.checkedAt)}`}
          {status.latencyMs !== null && ` · độ trễ ${status.latencyMs} ms`}
        </p>
      ) : (
        <form className="ts24-login" onSubmit={login}>
          <p style={{ flexBasis: '100%' }}>Tài khoản TS24: <b>{me.email}</b></p>
          <div>
            <label htmlFor="ts24-pw">Mật khẩu TS24</label>
            <input id="ts24-pw" type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy || pw === ''}>Đăng nhập</button>
        </form>
      )}
      {error && <p role="alert" className="banner-error">{error}</p>}
      {action.error && <p role="alert" className="banner-error">{action.error}</p>}
      <div className="ts24-actions">
        {check}
        {status.loggedIn && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              action.ask({
                title: 'Đăng xuất TS24?',
                message: 'Phiên TS24 sẽ bị xóa; cần nhập lại mật khẩu để tạo ticket.',
                confirmLabel: 'Đăng xuất',
                danger: true,
                run: async () => {
                  await apiClient.ts24.logout();
                  await onStatus(await apiClient.ts24.status());
                },
              })
            }
          >
            Đăng xuất TS24
          </button>
        )}
      </div>
      <ConfirmDialog {...action.dialogProps} />
    </section>
  );
}
