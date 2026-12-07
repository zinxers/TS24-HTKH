'use client';

import { useEffect, useRef, useState } from 'react';
import type { Ts24Pick, Ts24PickField } from '@ts24-htkh/shared';
import { apiClient } from '../../lib/api-client';
import { errorMessage } from '../../lib/errors';
import { isTs24Auth } from './ts24-errors';

interface Props {
  id: string;
  field: Ts24PickField;
  value: Ts24Pick | null;
  /** Có danh sách sẵn (Ticket Type, Tags) thì chọn từ danh sách, không tìm. */
  options?: Ts24Pick[];
  onChange: (v: Ts24Pick | null) => void;
  onAuthLost: () => void;
}

export function PickBox(p: Props) {
  return p.options ? <PickSelect {...p} options={p.options} /> : <PickSearch {...p} />;
}

function PickSelect({ id, value, options, onChange }: Props & { options: Ts24Pick[] }) {
  const all = value && !options.some((o) => o.id === value.id) ? [value, ...options] : options;
  return (
    <select id={id} value={value?.id ?? ''} onChange={(e) => onChange(all.find((o) => o.id === Number(e.target.value)) ?? null)}>
      <option value="">— Chọn —</option>
      {all.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
}

function PickSearch({ id, field, value, onChange, onAuthLost }: Props) {
  const [q, setQ] = useState<string | null>(null);
  const [items, setItems] = useState<Ts24Pick[]>([]);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function type(text: string) {
    setQ(text);
    setError(null);
    clearTimeout(timer.current);
    const n = ++seq.current;
    if (text.trim() === '') return setItems([]);
    timer.current = setTimeout(() => {
      apiClient.ts24
        .search(field, text.trim())
        .then((r) => n === seq.current && setItems(r))
        .catch((e: unknown) => {
          if (isTs24Auth(e)) onAuthLost();
          else if (n === seq.current) {
            setItems([]);
            setError(errorMessage(e));
          }
        });
    }, 300);
  }
  function close() {
    seq.current++;
    clearTimeout(timer.current);
    setError(null);
    setQ(null);
    setItems([]);
  }

  return (
    <>
      <input
        id={id}
        autoComplete="off"
        value={q ?? value?.name ?? ''}
        onChange={(e) => type(e.target.value)}
        onBlur={close}
        onKeyDown={(e) => e.key === 'Escape' && close()}
      />
      {error && <p role="alert" className="banner-error">{error}</p>}
      {items.length > 0 && (
        <ul className="ts24-list" role="listbox" aria-label="Kết quả tìm">
          {items.map((it) => (
            <li key={it.id} role="option" aria-selected={it.id === value?.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(it);
                  close();
                }}
              >
                {it.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
