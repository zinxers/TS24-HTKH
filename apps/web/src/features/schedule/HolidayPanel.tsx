'use client';

import {
  addDays,
  holidayGroups,
  holidayLabel,
  scheduleWeeks,
  toVnDate,
  type Holiday,
  type IsoDate,
  type YearMonth,
} from '@ts24-htkh/shared';
import { useEffect, useState } from 'react';
import { LoadError } from '../../components/LoadError';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ApiError, apiClient } from '../../lib/api-client';
import { useCurrentUser } from '../../lib/current-user';
import { errorMessage } from '../../lib/errors';
import { useConfirmAction } from '../../components/useConfirmAction';
import { HolidayDialog } from './HolidayDialog';

const vn = (d: IsoDate) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/**
 * Khung "Ngày nghỉ lễ" của Trưởng phòng: các đợt nghỉ còn ngày từ thứ Hai tuần đầu tháng đang xem trở đi
 * (đọc 400 ngày, giới hạn của API). Trang giữ trạng thái đóng, mở để đổi tháng không gập lại; lỗi và hộp thoại nằm ngoài `details` để thấy được cả khi đóng. Thêm, bỏ xong thì báo `onChanged` để trang tải lại lịch.
 */
export function HolidayPanel({
  month,
  open,
  onOpen,
  onChanged,
}: {
  month: YearMonth;
  open?: boolean;
  onOpen?: (open: boolean) => void;
  onChanged: () => void;
}) {
  const { leave } = useCurrentUser();
  const [list, setList] = useState<Holiday[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [reload, setReload] = useState(0);
  const action = useConfirmAction(() => void leave());
  const start = addDays(scheduleWeeks(month)[0]!, -4);
  // Đọc lùi thêm 31 ngày (độ dài tối đa một đợt) để đợt vắt qua mốc hiện đủ và Bỏ được cả đợt.
  const from = addDays(start, -31);

  useEffect(() => {
    let stale = false;
    setLoadError(null);
    apiClient.holidays.list({ from, to: addDays(from, 399) }).then(
      (l) => !stale && setList(l),
      (e: unknown) => {
        if (stale) return;
        if (e instanceof ApiError && e.status === 401) void leave();
        else setLoadError(errorMessage(e));
      },
    );
    return () => {
      stale = true;
    };
  }, [from, reload, leave]);

  const changed = () => {
    setReload((n) => n + 1);
    onChanged();
  };
  const groups = list ? holidayGroups(list).filter((g) => g.to >= start) : [];
  const today = toVnDate(new Date());
  const coming = groups.filter((g) => g.to >= today);
  const summaryText = coming.length
    ? `${coming.length} đợt sắp tới: ${holidayLabel(coming[0]!, true)}`
    : groups.length
      ? `${groups.length} đợt đã qua`
      : 'Chưa có ngày nghỉ lễ';
  const error = adding ? null : action.error;

  return (
    <section aria-labelledby="hol-h">
      {loadError && <LoadError message={loadError} onRetry={() => setReload((n) => n + 1)} />}
      {error && (
        <p role="alert" className="banner-error">
          {error}
        </p>
      )}
      <details className="hol-card" open={open} onToggle={(e) => onOpen?.(e.currentTarget.open)}>
        <summary>
          <h2 id="hol-h">Ngày nghỉ lễ</h2>
          {list && <span>{summaryText}</span>}
        </summary>
        <div className="hol-body">
          <ul>
            {groups.map((g) => {
              const label = holidayLabel(g, true);
              return (
                <li key={g.from}>
                  <span>{label}</span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-label={`Bỏ ${label}`}
                    onClick={() =>
                      action.ask({
                        title: 'Bỏ ngày nghỉ lễ?',
                        message: `Bỏ đợt “${label}”. Lịch và phần theo dõi báo cáo sẽ tính lại các ngày này là ngày làm việc.`,
                        confirmLabel: 'Bỏ ngày lễ',
                        danger: true,
                        run: async () => {
                          await apiClient.holidays.remove({ from: g.from, to: g.to });
                          changed();
                        },
                      })
                    }
                  >
                    Bỏ
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              action.setError(null);
              setAdding(true);
            }}
          >
            Thêm
          </button>
        </div>
      </details>
      {adding && (
        <HolidayDialog
          error={action.error}
          busy={action.busy}
          onCancel={() => setAdding(false)}
          onSubmit={(input) =>
            action.ask({
              title: 'Thêm ngày nghỉ lễ',
              message: `Thêm ngày nghỉ “${input.name.trim()}” ${
                input.to ? `từ ${vn(input.from)} đến ${vn(input.to)}` : `ngày ${vn(input.from)}`
              }? Lịch và phần theo dõi báo cáo sẽ tính các ngày này là ngày lễ.`,
              confirmLabel: 'Thêm',
              run: async () => {
                await apiClient.holidays.add(input);
                setAdding(false);
                changed();
              },
            })
          }
        />
      )}
      <ConfirmDialog {...action.dialogProps} />
    </section>
  );
}
