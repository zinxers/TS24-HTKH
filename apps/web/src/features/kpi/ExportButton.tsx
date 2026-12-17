'use client';

import { useEffect, useRef, useState } from 'react';
import { BusyLabel } from '../../components/BusyLabel';
import { ApiError } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { errorMessage } from '../accounts/labels';
import { saveBlob } from '../reports/saveBlob';

/** Nút "Xuất Excel": tải file từ server rồi lưu; chỉ xem/tải nên không hỏi xác nhận. Lỗi hiện qua `onError`. */
export function ExportButton({ load, onError }: { load: () => Promise<{ blob: Blob; fileName: string }>; onError: (message: string | null) => void }) {
  const { leave } = useCurrentUser();
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = async () => {
    onError(null);
    setBusy(true);
    try {
      const { blob, fileName } = await load();
      await saveBlob(blob, fileName);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) void leave();
      else if (mounted.current) onError(errorMessage(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <button className="btn btn-primary" type="button" disabled={busy} aria-busy={busy} onClick={() => void run()}>
      <BusyLabel busy={busy} label="Xuất Excel" busyLabel="Đang xuất…" />
    </button>
  );
}
