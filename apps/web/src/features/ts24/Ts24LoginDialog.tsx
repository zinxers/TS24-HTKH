'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Ts24Status } from '@ts24-htkh/shared';
import { ApiError, apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { useCurrentUser } from '../../lib/current-user';

interface FormProps {
  onStatus: (s: Ts24Status) => void | Promise<void>;
  /** Mất phiên web (401). */
  onAuthLost: () => void;
  /** Nút thêm cạnh nút Đăng nhập (vd Hủy trong hộp thoại). */
  children?: ReactNode;
}

/** Form mật khẩu TS24; tài khoản luôn là email web. Không giữ mật khẩu sau khi gửi. */
export function Ts24LoginForm({ onStatus, onAuthLost, children }: FormProps) {
  const { me } = useCurrentUser();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function login(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onStatus(await apiClient.ts24.login(pw));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && err.code !== 'TS24_AUTH') onAuthLost();
      setError(errorMessage(err));
    } finally {
      setPw('');
      setBusy(false);
    }
  }

  return (
    <>
      <form className="ts24-login" onSubmit={(e) => void login(e)}>
        <p style={{ flexBasis: '100%' }}>Tài khoản TS24: <b>{me.email}</b></p>
        <div>
          <label htmlFor="ts24-pw">Mật khẩu TS24</label>
          <input id="ts24-pw" type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy || pw === ''}>Đăng nhập</button>
        {children}
      </form>
      {error && <p role="alert" className="banner-error">{error}</p>}
    </>
  );
}

/** Hộp đăng nhập TS24 (chưa đăng nhập hoặc hết phiên giữa lô); `onDone(true)` khi đã đăng nhập, `false` khi Hủy/Esc. */
export function Ts24LoginDialog({ open, onDone }: { open: boolean; onDone: (ok: boolean) => void }) {
  const { leave } = useCurrentUser();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!open || !d) return;
    d.showModal();
    return () => d.close();
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      className="form-dialog ts24-card"
      aria-labelledby="ts24-login-title"
      onCancel={(e) => {
        e.preventDefault();
        onDone(false);
      }}
    >
      <h2 id="ts24-login-title">Đăng nhập TS24</h2>
      <p>Phiên TS24 chưa có hoặc đã hết hạn. Đăng nhập để tiếp tục; dòng còn chờ sẽ chạy tiếp.</p>
      <Ts24LoginForm
        onStatus={(s) => {
          if (s.loggedIn) onDone(true);
        }}
        onAuthLost={() => void leave()}
      >
        <button type="button" className="btn btn-secondary" onClick={() => onDone(false)}>Hủy</button>
      </Ts24LoginForm>
    </dialog>
  );
}
