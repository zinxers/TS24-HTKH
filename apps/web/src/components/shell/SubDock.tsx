'use client';

import type { Role } from '@ts24-htkh/shared';
import { motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { isTabActive, type NavSection } from './nav';

const SPRING = { type: 'spring', stiffness: 500, damping: 40 } as const;

interface SubDockProps {
  section: NavSection;
  role: Role;
  badges?: Record<string, ReactNode>; // theo href tab, ví dụ số ticket đang mở
}

/** Dock tab con của mục đang mở: cố định giữa đáy (desktop), ngay dưới AppBar và cuộn ngang (≤767px). */
export function SubDock({ section, role, badges }: SubDockProps) {
  const pathname = usePathname();
  const current = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    // Màn hẹp: đưa tab đang chọn vào khung cuộn. Không trả Promise của scrollIntoView (Chrome mới) làm cleanup.
    current.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [pathname]);
  const tabs = (section.tabs ?? []).filter((t) => !t.lead || role !== 'staff');
  if (!tabs.length) return null;
  return (
    <nav className="dock" aria-label={section.label}>
      <div className="dock-in">
        {tabs.map((t) => {
          const on = isTabActive(t.href, pathname);
          return (
            <Link key={t.href} href={t.href} ref={on ? current : undefined} aria-current={on ? 'page' : undefined}>
              {on && <motion.span className="dock-ind" layoutId="dock-active" transition={SPRING} />}
              <span className="dock-lbl">{t.label}</span>
              {badges?.[t.href]}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
