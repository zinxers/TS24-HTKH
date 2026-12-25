import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NAV_SECTIONS } from './nav';
import { SubDock } from './SubDock';

const path = vi.hoisted(() => ({ current: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));

const section = (href: string) => NAV_SECTIONS.find((s) => s.href === href)!;

beforeEach(() => {
  path.current = '/';
});

describe('SubDock', () => {
  it('staff ở /kpi/mine: 3 tab, KPI của tôi đang chọn', () => {
    path.current = '/kpi/mine';
    render(<SubDock section={section('/kpi')} role="staff" />);
    const nav = screen.getByRole('navigation', { name: 'Báo cáo KPI' });
    expect(within(nav).getAllByRole('link')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'KPI của tôi' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Báo cáo KPI' })).not.toHaveAttribute('aria-current');
  });

  it('manager: thêm tab KPI theo team', () => {
    path.current = '/team';
    render(<SubDock section={section('/kpi')} role="manager" />);
    expect(screen.getAllByRole('link')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'KPI theo team' })).toHaveAttribute('aria-current', 'page');
  });

  it('mục không có tab: không render gì', () => {
    const { container } = render(<SubDock section={section('/schedule')} role="head" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('tab nằm trong khung cuộn riêng, tách khỏi nền kính', () => {
    render(<SubDock section={section('/ts24')} role="staff" />);
    const nav = screen.getByRole('navigation', { name: 'TS24 Helpdesk' });
    expect(nav.children).toHaveLength(1);
    expect(nav.firstElementChild).toHaveClass('dock-in');
    expect(within(nav.firstElementChild as HTMLElement).getAllByRole('link').length).toBeGreaterThan(1);
  });

  it('badges gắn theo href tab', () => {
    path.current = '/ts24/images';
    render(<SubDock section={section('/ts24')} role="staff" badges={{ '/ts24/close': <span>7</span> }} />);
    expect(screen.getByRole('link', { name: /Đóng ticket/ })).toHaveTextContent('7');
  });
});
