import { describe, expect, it } from 'vitest';
import { UserMenu } from '../../../features/profile/UserMenu';
import { Ts24OpenBadge } from '../../../features/ts24/Ts24OpenBadge';
import AppLayout from './layout';

describe('(app)/layout → AppShell', () => {
  it('truyền UserMenu và badge số ticket đang mở cho tab Đóng ticket', () => {
    const el = AppLayout({ children: null });
    expect(el.props.userMenu.type).toBe(UserMenu);
    expect(el.props.badges['/ts24/close'].type).toBe(Ts24OpenBadge);
  });
});
