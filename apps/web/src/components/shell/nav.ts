import type { Role } from '@ts24-htkh/shared';

export type NavIcon = 'home' | 'kpi' | 'mine' | 'rates' | 'team' | 'reports' | 'accounts' | 'schedule' | 'ts24';
/** lead: chỉ Trưởng phòng/Quản lý (gợi ý giao diện; luật nằm ở backend). */
export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  lead?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Trang chủ', icon: 'home' },
  { href: '/kpi', label: 'Báo cáo KPI', icon: 'kpi' },
  { href: '/ts24', label: 'TS24 Helpdesk', icon: 'ts24' },
  { href: '/kpi/mine', label: 'KPI của tôi', icon: 'mine' },
  { href: '/kpi/rates', label: 'Đơn giá KPI', icon: 'rates' },
  { href: '/schedule', label: 'Lịch làm việc', icon: 'schedule' },
  { href: '/team', label: 'KPI theo team', icon: 'team', lead: true },
  { href: '/reports', label: 'Báo cáo tổng hợp', icon: 'reports', lead: true },
  { href: '/accounts', label: 'Quản lý tài khoản', icon: 'accounts', lead: true },
];

export function navFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((i) => !i.lead || role !== 'staff');
}

export function isActive(href: string, pathname: string): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  return href === '/ts24' ? p.startsWith('/ts24') : p === href;
}

/** Khung kính mờ (Mốc 13a): mục chính trên rail, tab con trên dock. lead như NavItem. */
export interface NavTab {
  href: string;
  label: string;
  lead?: boolean;
}
export interface NavSection {
  href: string;
  label: string;
  icon: NavIcon;
  lead?: boolean;
  tabs?: NavTab[];
}

export const NAV_SECTIONS: NavSection[] = [
  { href: '/', label: 'Trang chủ', icon: 'home' },
  {
    href: '/kpi',
    label: 'Báo cáo KPI',
    icon: 'kpi',
    tabs: [
      { href: '/kpi', label: 'Báo cáo KPI' },
      { href: '/kpi/mine', label: 'KPI của tôi' },
      { href: '/kpi/rates', label: 'Đơn giá KPI' },
      { href: '/team', label: 'KPI theo team', lead: true },
    ],
  },
  {
    href: '/ts24',
    label: 'TS24 Helpdesk',
    icon: 'ts24',
    tabs: [
      { href: '/ts24/images', label: 'Tạo từ ảnh' },
      { href: '/ts24/ticket', label: 'Ticket' },
      { href: '/ts24/email', label: 'Email' },
      { href: '/ts24/close', label: 'Đóng ticket' },
      { href: '/ts24/settings', label: 'Cấu hình TS24' },
    ],
  },
  { href: '/schedule', label: 'Lịch làm việc', icon: 'schedule' },
  { href: '/reports', label: 'Báo cáo tổng hợp', icon: 'reports', lead: true },
  { href: '/accounts', label: 'Quản lý tài khoản', icon: 'accounts', lead: true },
];

export function sectionsFor(role: Role): NavSection[] {
  const ok = (i: { lead?: boolean }) => !i.lead || role !== 'staff';
  return NAV_SECTIONS.filter(ok).map((s) => (s.tabs ? { ...s, tabs: s.tabs.filter(ok) } : s));
}

const trim = (p: string) => (p.length > 1 ? p.replace(/\/$/, '') : p);
const under = (p: string, href: string) => p === href || p.startsWith(href + '/');

export function activeSection(pathname: string): NavSection | null {
  const p = trim(pathname);
  return (
    NAV_SECTIONS.find((s) =>
      s.href === '/' ? p === '/' : under(p, s.href) || (s.tabs ?? []).some((t) => under(p, t.href)),
    ) ?? null
  );
}

export function isTabActive(href: string, pathname: string): boolean {
  return trim(pathname) === href;
}
