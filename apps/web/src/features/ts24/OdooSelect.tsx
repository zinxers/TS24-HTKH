'use client';

import { ts24Fold, type Ts24OptionField, type Ts24Pick } from '@ts24-htkh/shared';
import { useEffect, useId, useRef, useState } from 'react';
import { apiClient } from '../../lib/api-client';
import { isTs24Auth } from './ts24-errors';
import { useOdooOptions } from './useOdooOptions';

type Props = {
  id: string;
  field: Ts24OptionField;
  value: Ts24Pick | null;
  onChange: (v: Ts24Pick) => void;
  /** Hết phiên TS24; trả `true` khi đã đăng nhập lại thì tự nạp lại danh sách. */
  onAuthLost: () => void | Promise<boolean>;
  invalid?: boolean;
  disabled?: boolean;
};

export function OdooSelect({ id, field, value, onChange, onAuthLost, invalid, disabled }: Props) {
  const listId = useId();
  const { items, truncated, error, load } = useOdooOptions(field, onAuthLost);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [remote, setRemote] = useState<Ts24Pick[]>([]);
  const btn = useRef<HTMLButtonElement>(null);
  const seq = useRef(0);
  const authRef = useRef(onAuthLost);
  authRef.current = onAuthLost;
  const folded = ts24Fold(q);

  // Quá 500 mục: gõ ≥ 2 ký tự thì hỏi thêm TS24, gộp với danh sách đã nạp.
  useEffect(() => {
    const n = ++seq.current;
    if (!open || !truncated || folded.length < 2) return setRemote([]);
    const t = setTimeout(() => {
      apiClient.ts24
        .search(field, q.trim())
        .then((r) => n === seq.current && setRemote(r))
        .catch((e: unknown) => void (isTs24Auth(e) && authRef.current()));
    }, 300);
    return () => clearTimeout(t);
  }, [open, truncated, folded, q, field]);

  const local = (items ?? []).filter((it) => ts24Fold(it.name).includes(folded));
  const shown = [...local, ...remote.filter((r) => !local.some((l) => l.id === r.id))];
  const stale = !!value && !!items && !truncated && !items.some((it) => it.id === value.id);

  function close(refocus: boolean) {
    setOpen(false);
    setQ('');
    setActive(0);
    if (refocus) btn.current?.focus();
  }
  function pick(it: Ts24Pick) {
    onChange(it);
    close(true);
  }
  function key(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, shown.length - 1));
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
    else if (e.key === 'Enter' && shown[active]) pick(shown[active]);
    else if (e.key === 'Escape') close(true);
    else return;
    e.preventDefault();
  }

  return (
    <div className="odoo-select" onBlur={(e) => open && !e.currentTarget.contains(e.relatedTarget) && close(false)}>
      <button
        ref={btn}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
        aria-invalid={invalid || undefined}
        disabled={disabled}
        className="odoo-select-btn"
        onClick={() => {
          if (open) return close(false);
          setOpen(true);
          load();
        }}
      >
        <span>{value ? `${value.name}${stale ? ' (không còn trên TS24)' : ''}` : '— Chọn —'}</span> ▾
      </button>
      {open && (
        <div className="ts24-list odoo-select-pop">
          <input
            autoFocus
            autoComplete="off"
            placeholder="Lọc…"
            aria-label="Lọc"
            aria-activedescendant={shown[active] ? `${listId}-${shown[active].id}` : undefined}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={key}
          />
          {error && (
            <p role="alert" className="banner-error">
              {error} <button type="button" onClick={load}>Thử lại</button>
            </p>
          )}
          {!error && !items && <p className="muted">Đang nạp…</p>}
          <ul id={listId} role="listbox" aria-label="Danh sách">
            {shown.map((it, i) => (
              <li
                key={it.id}
                id={`${listId}-${it.id}`}
                role="option"
                aria-selected={it.id === value?.id}
                data-active={i === active || undefined}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(it)}
              >
                {it.name}
              </li>
            ))}
          </ul>
          {items && (
            <p className="muted odoo-select-foot">
              {items.length} mục · nạp từ TS24{truncated && ' · Còn nữa, gõ để tìm trên TS24'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
