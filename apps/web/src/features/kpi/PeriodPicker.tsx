'use client';

import {
  MAX_RANGE_DAYS,
  isIsoDate,
  kpiRangeSchema,
  previousPeriod,
  quarterPeriod,
  runningMonthPeriod,
  toVnDate,
  weekPeriod,
  type IsoDate,
  type Period,
} from '@ts24-htkh/shared';
import { useId, useState } from 'react';

const PRESETS: { label: string; of: (today: IsoDate) => Period }[] = [
  { label: 'Tuần này', of: weekPeriod },
  { label: 'Tuần trước', of: (t) => previousPeriod(weekPeriod(t)) },
  { label: 'Tháng này', of: runningMonthPeriod },
  { label: 'Tháng trước', of: (t) => previousPeriod(runningMonthPeriod(t)) },
  { label: 'Quý này', of: (t) => quarterPeriod(t) },
  { label: 'Quý trước', of: (t) => quarterPeriod(t, -1) },
];
const DEFAULT_PRESET = 'Tháng này';

/** Kỳ mặc định: tháng TS24 đang chạy theo ngày VN. */
export const defaultPeriod = (): Period => runningMonthPeriod(toVnDate(new Date()));

/** Nút kỳ nhanh + từ ngày – đến ngày. Nhập tay thì bỏ chọn chip. Khoảng sai thì báo ở ô vừa sửa, không gọi `onChange`. */
export function PeriodPicker({
  value,
  onChange,
  defaultPreset = DEFAULT_PRESET,
}: {
  value: Period;
  onChange: (p: Period) => void;
  defaultPreset?: string;
}) {
  const [preset, setPreset] = useState<string | null>(defaultPreset);
  // Khoảng đang nhập dở nhưng chưa hợp lệ; null = đang theo `value`.
  const [bad, setBad] = useState<{ range: Period; key: keyof Period; message: string } | null>(null);
  const errId = useId();
  const shown = bad?.range ?? value;

  const pick = (p: (typeof PRESETS)[number]) => {
    setPreset(p.label);
    setBad(null);
    onChange(p.of(toVnDate(new Date())));
  };
  const edit = (key: keyof Period, v: string) => {
    setPreset(null);
    if (!isIsoDate(v)) return;
    const range = { ...shown, [key]: v };
    const check = kpiRangeSchema.safeParse({ from: range.start, to: range.end });
    setBad(check.success ? null : { range, key, message: check.error.issues[0]!.message });
    if (check.success) onChange(range);
  };

  const field = (key: keyof Period) => ({
    className: bad?.key === key ? 'kin invalid' : 'kin',
    type: 'date',
    value: shown[key],
    'aria-invalid': bad?.key === key || undefined,
    'aria-describedby': bad?.key === key ? errId : undefined,
  });

  return (
    <>
      <div className="chips" role="group" aria-label="Chọn kỳ nhanh">
        {PRESETS.map((p) => (
          <button key={p.label} className="chip" type="button" aria-pressed={preset === p.label} onClick={() => pick(p)}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="range">
        <label>
          Từ ngày
          <input {...field('start')} onChange={(e) => edit('start', e.target.value)} />
        </label>
        <label>
          Đến ngày
          <input {...field('end')} onChange={(e) => edit('end', e.target.value)} />
        </label>
        {bad && (
          <p id={errId} role="alert" className="cell-err">
            {bad.message}
          </p>
        )}
        <p className="range-note">Chọn tay từ ngày – đến ngày thì chip kỳ nhanh bỏ chọn. Tối đa {MAX_RANGE_DAYS} ngày.</p>
      </div>
    </>
  );
}
