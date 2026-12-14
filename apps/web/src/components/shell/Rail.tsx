'use client';

import type { Role } from '@ts24-htkh/shared';
import { motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldMark } from '../Logo';
import { NavGlyph } from './icons';
import { activeSection, sectionsFor } from './nav';

const SPRING = { type: 'spring', stiffness: 500, damping: 40 } as const;

/** Rail điều hướng dọc (Mốc 13a): tâm nằm trên mép trái panel; màn hẹp thành hàng cố định ở đáy. */
export function Rail({ role }: { role: Role | null }) {
  const pathname = usePathname();
  const current = activeSection(pathname)?.href;
  return (
    <nav className="rail" aria-label="Điều hướng chính">
      <span className="rail-logo" role="img" aria-label="TS24 Hỗ trợ khách hàng">
        <ShieldMark />
      </span>
      {(role ? sectionsFor(role) : []).map((s) => {
        const on = s.href === current;
        return (
          <Link key={s.href} href={s.href} aria-label={s.label} aria-current={on ? 'page' : undefined}>
            {on && <motion.span className="rail-ind" layoutId="rail-active" transition={SPRING} />}
            <NavGlyph name={s.icon} />
            <span className="tip" aria-hidden="true">
              {s.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
