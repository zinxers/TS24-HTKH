'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useOpenCount } from './useOpenCount';

const TABS = [
  { href: '/ts24/images', label: 'Tạo từ ảnh' },
  { href: '/ts24/ticket', label: 'Ticket' },
  { href: '/ts24/email', label: 'Email' },
  { href: '/ts24/close', label: 'Đóng ticket' },
  { href: '/ts24/settings', label: 'Cấu hình TS24' },
];

/** Nhóm 5 nút của mục TS24 Helpdesk trên AppBar. */
export function Ts24Tabs() {
  const pathname = usePathname();
  const count = useOpenCount();
  const current = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [pathname]);
  return (
    <nav className="ts24-tabs" aria-label="TS24 Helpdesk">
      {TABS.map((t) => {
        const on = pathname.replace(/\/$/, '') === t.href;
        return (
          <Link key={t.href} href={t.href} ref={on ? current : undefined} className={on ? 'tab on' : 'tab'} aria-current={on ? 'page' : undefined}>
            {t.label}
            {t.href === '/ts24/close' && count !== null && <span className="badge">{count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
