'use client';

import type { Role } from '@ts24-htkh/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { applyTheme } from '../../lib/theme';
import { NavGlyph } from './icons';
import { sectionsFor, type NavIcon } from './nav';

interface Row {
  key: string;
  label: string;
  sub?: string;
  icon: NavIcon | 'theme';
  href?: string; // trang: đi bằng <a> thật để chặn rời trang (useLeaveGuard) bắt được
  run?: () => void;
}

const HINTS = ['Đi tới Lịch làm việc…', 'Tạo ticket từ ảnh…', 'Xem KPI của tôi…'];

/** So khớp bỏ dấu, không phân biệt hoa thường; đ → d. */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

const ThemeGlyph = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);

/** Ô "hỏi" giữa AppBar và bảng lệnh Ctrl+K: tìm trang theo vai trò và đổi giao diện. */
export function CommandPalette({ role }: { role: Role }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [hint, setHint] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();

  const close = () => {
    setOpen(false);
    setQ('');
    setActive(0);
  };

  const pages = useMemo<Row[]>(
    () =>
      sectionsFor(role).flatMap((s) =>
        (s.tabs ?? [s]).map((t) => ({
          key: t.href,
          label: t.label,
          sub: s.tabs ? s.label : undefined,
          icon: s.icon,
          href: t.href,
        })),
      ),
    [role],
  );
  const actions: Row[] = [
    {
      key: 'theme',
      label: 'Đổi giao diện sáng/tối',
      icon: 'theme',
      run: () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'),
    },
  ];
  const f = fold(q.trim());
  const shownPages = pages.filter((r) => fold(r.label).includes(f));
  const shownActions = actions.filter((r) => fold(r.label).includes(f));
  const rows = [...shownPages, ...shownActions];
  const optId = (i: number) => `${id}-o${i}`;

  // Ctrl/⌘+K toàn cục, kể cả khi đang gõ trong ô nhập; không mở chồng lên hộp thoại khác.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey)) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      setOpen(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const dialog = ref.current!;
    const prev = document.activeElement;
    dialog.showModal();
    inputRef.current!.focus();
    return () => {
      dialog.close();
      if (prev instanceof HTMLElement && prev.isConnected) prev.focus();
    };
  }, [open]);

  // Chữ gợi ý đổi vòng; tắt khi người dùng giảm chuyển động.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setHint((h) => (h + 1) % HINTS.length), 3200);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (open) document.getElementById(optId(active))?.scrollIntoView({ block: 'nearest' });
  });

  const pick = (i: number) => {
    const row = rows[i];
    if (!row) return;
    close();
    if (row.href) document.getElementById(optId(i))?.querySelector('a')?.click();
    else row.run?.();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!rows.length) return;
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => (a + d + rows.length) % rows.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(active);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };

  const renderRow = (r: Row, i: number) => (
    <div
      key={r.key}
      id={optId(i)}
      role="option"
      aria-selected={i === active}
      className={i === active ? 'p-row on' : 'p-row'}
      onMouseMove={() => setActive(i)}
      onClick={() => pick(i)}
    >
      <span className="ic">{r.icon === 'theme' ? <ThemeGlyph /> : <NavGlyph name={r.icon} />}</span>
      {r.href ? (
        <a
          href={r.href}
          tabIndex={-1}
          onClick={(e) => {
            e.preventDefault();
            router.push(r.href!);
          }}
        >
          <b>{r.label}</b>
          {r.sub && <small>{r.sub}</small>}
        </a>
      ) : (
        <span>
          <b>{r.label}</b>
          {r.sub && <small>{r.sub}</small>}
        </span>
      )}
    </div>
  );

  return (
    <>
      <button type="button" className="ask" aria-label="Mở bảng lệnh (Ctrl K)" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className="orb" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
        </span>
        <span className="ask-hint" aria-hidden="true">
          {HINTS[hint]}
        </span>
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>
      {open && (
        <dialog
          ref={ref}
          className="palette"
          aria-label="Bảng lệnh"
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
          onClick={(e) => e.target === e.currentTarget && close()}
        >
          <div className="p-in">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              ref={inputRef}
              role="combobox"
              aria-label="Tìm trang"
              aria-expanded="true"
              aria-controls={`${id}-list`}
              aria-activedescendant={rows.length ? optId(active) : undefined}
              aria-autocomplete="list"
              placeholder="Tìm trang hoặc thao tác…"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
            />
            <kbd aria-hidden="true">Esc</kbd>
          </div>
          <div className="p-list" id={`${id}-list`} role="listbox" aria-label="Kết quả">
            {shownPages.length > 0 && (
              <div role="group" aria-labelledby={`${id}-gp`}>
                <div className="p-grp" id={`${id}-gp`} role="presentation">
                  Trang
                </div>
                {shownPages.map((r, i) => renderRow(r, i))}
              </div>
            )}
            {shownActions.length > 0 && (
              <div role="group" aria-labelledby={`${id}-ga`}>
                <div className="p-grp" id={`${id}-ga`} role="presentation">
                  Thao tác
                </div>
                {shownActions.map((r, i) => renderRow(r, shownPages.length + i))}
              </div>
            )}
            {rows.length === 0 && (
              <p className="p-empty" role="status">
                Không tìm thấy trang
              </p>
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
