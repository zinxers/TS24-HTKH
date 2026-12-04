'use client';

import { useId, useState } from 'react';

export type RecalcChoice = 'week1' | 'prev';

interface Props {
  /** Số tuần của tháng; 1 tuần thì tắt lựa chọn 1. */
  weeks: number;
  /** Nhãn tháng trước, ví dụ `01/2027`. */
  prevLabel: string;
  hasPrev: boolean;
  initial: RecalcChoice;
  onChange: (c: RecalcChoice) => void;
}

/** Hai lựa chọn trong hộp thoại Tính lại (spec 2026-12-04-off-chieu-chia-deu, mục Giao diện). */
export function RecalcOptions(p: Props) {
  const [choice, setChoice] = useState(p.initial);
  const name = useId();
  const opts: { value: RecalcChoice; title: string; desc: string; disabled: boolean }[] = [
    {
      value: 'week1',
      title: 'Từ tuần 1 tháng này',
      desc: p.weeks > 1 ? `Giữ tuần 1, xếp lại tuần 2–${p.weeks}.` : 'Tháng chỉ có 1 tuần',
      disabled: p.weeks <= 1,
    },
    {
      value: 'prev',
      title: 'Từ 2 tuần cuối tháng trước',
      desc: p.hasPrev
        ? `Xếp lại cả tháng, nối tiếp lịch ${p.prevLabel}.`
        : `Tháng ${p.prevLabel} chưa có lịch`,
      disabled: !p.hasPrev,
    },
  ];
  return (
    <div className="recalc-opts" role="radiogroup" aria-label="Cách tính lại">
      {opts.map((o) => (
        <label key={o.value} className="recalc-opt" data-disabled={o.disabled || undefined}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={choice === o.value}
            disabled={o.disabled}
            onChange={() => {
              setChoice(o.value);
              p.onChange(o.value);
            }}
          />
          <span>
            <b>{o.title}</b>
            <small>{o.desc}</small>
          </span>
        </label>
      ))}
    </div>
  );
}
