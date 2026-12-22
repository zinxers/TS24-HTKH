'use client';

import { toVnDate, yearPlanRange } from '@ts24-htkh/shared';
import { useEffect, useState } from 'react';
import { LoadError } from '../../components/LoadError';
import { Field, FormDialog } from '../../components/FormDialog';
import { ApiError, apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { saveBlob } from '../reports/saveBlob';

/** Chọn năm rồi tải file "Đăng ký lịch làm việc năm" trình CEO. Chỉ tải file, không đổi dữ liệu. */
export function YearPlanDialog({ onClose, onAuthLost }: { onClose: () => void; onAuthLost: () => void }) {
  const [thisYear] = useState(() => Number(toVnDate(new Date()).slice(0, 4)));
  const [year, setYear] = useState(thisYear + 1);
  const [count, setCount] = useState<{ year: number; n: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null); // lỗi tạo file

  useEffect(() => {
    let stale = false;
    setLoadError(null);
    apiClient.holidays.list(yearPlanRange(year)).then(
      (list) => !stale && setCount({ year, n: list.length }),
      (e: unknown) => {
        if (stale) return;
        if (e instanceof ApiError && e.status === 401) onAuthLost();
        else setLoadError(errorMessage(e));
      },
    );
    return () => {
      stale = true;
    };
  }, [year, onAuthLost, reloadKey]);

  const shown = count?.year === year ? count.n : null;
  const hint =
    shown === null
      ? undefined
      : shown === 0
        ? `Năm ${year} chưa có ngày lễ nào; bảng sẽ không có tuần nghỉ lễ.`
        : `Đã nhập ${shown} ngày lễ trong năm ${year}.`;

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      const { blob, fileName } = await apiClient.schedule.yearPlanFile(year);
      await saveBlob(blob, fileName);
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onAuthLost();
      else setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <FormDialog
      title="Kế hoạch năm"
      submitLabel="Tải Excel"
      busyLabel="Đang tạo file…"
      hint={hint}
      error={error}
      busy={busy}
      onCancel={onClose}
      onSubmit={() => void download()}
    >
      <Field label="Năm">
        {(id) => (
          <select
            id={id}
            value={year}
            disabled={busy}
            onChange={(e) => {
              setError(null);
              setYear(Number(e.target.value));
            }}
          >
            {[thisYear, thisYear + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        )}
      </Field>
      {loadError && <LoadError message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />}
    </FormDialog>
  );
}
