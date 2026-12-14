import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, NAV_SECTIONS, activeSection, isActive, isTabActive, navFor, sectionsFor } from './nav';

describe('nav', () => {
  it('isActive so khớp đúng, bỏ "/" cuối', () => {
    expect(isActive('/kpi', '/kpi/mine')).toBe(false);
    expect(isActive('/kpi', '/kpi/')).toBe(true);
    expect(isActive('/', '/')).toBe(true);
  });
  it('TS24 Helpdesk ngay sau Báo cáo KPI, sáng với mọi /ts24/*', () => {
    const labels = NAV_ITEMS.map((i) => i.label);
    expect(labels[labels.indexOf('Báo cáo KPI') + 1]).toBe('TS24 Helpdesk');
    expect(labels).not.toContain('Tạo từ ảnh');
    expect(labels).not.toContain('Cấu hình TS24');
    expect(isActive('/ts24', '/ts24/close')).toBe(true);
    expect(isActive('/kpi', '/kpi/mine')).toBe(false);
  });
  it('navFor theo vai trò', () => {
    expect(navFor('staff').map((i) => i.href)).toEqual(['/', '/kpi', '/ts24', '/kpi/mine', '/kpi/rates', '/schedule']);
    expect(navFor('manager')).toHaveLength(9);
  });
});

describe('nav: mục và tab con', () => {
  it('sectionsFor(staff) bỏ mục và tab lead', () => {
    const s = sectionsFor('staff');
    expect(s.map((i) => i.href)).toEqual(['/', '/kpi', '/ts24', '/schedule']);
    expect(s.find((i) => i.href === '/kpi')?.tabs?.map((t) => t.href)).not.toContain('/team');
  });
  it.each(['manager', 'head'] as const)('sectionsFor(%s) đủ 6 mục, tab KPI có /team', (role) => {
    const s = sectionsFor(role);
    expect(s).toHaveLength(6);
    expect(s.find((i) => i.href === '/kpi')?.tabs?.map((t) => t.href)).toContain('/team');
  });
  it('sectionsFor không sửa NAV_SECTIONS', () => {
    sectionsFor('staff');
    expect(NAV_SECTIONS.find((i) => i.href === '/kpi')?.tabs).toHaveLength(4);
  });
  it('activeSection theo đường dẫn, bỏ "/" cuối, trang lạ → null', () => {
    expect(activeSection('/')?.href).toBe('/');
    expect(activeSection('/kpi/mine/')?.href).toBe('/kpi');
    expect(activeSection('/team')?.href).toBe('/kpi');
    expect(activeSection('/ts24/abc')?.href).toBe('/ts24');
    expect(activeSection('/kpix')).toBeNull();
    expect(activeSection('/khong-co')).toBeNull();
  });
  it('isTabActive so khớp đúng tab, bỏ "/" cuối', () => {
    expect(isTabActive('/kpi', '/kpi/mine')).toBe(false);
    expect(isTabActive('/kpi/mine', '/kpi/mine/')).toBe(true);
  });
});
