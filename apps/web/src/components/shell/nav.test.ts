import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, isActive, navFor } from './nav';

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
